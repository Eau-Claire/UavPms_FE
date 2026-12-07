import { describe, expect, it } from 'vitest';
import type { LayerSpecification } from 'maplibre-gl';
import * as gisStyle from './gis-style';
import {
  assignRegionAbbreviations,
  buildAssetTowerLayers,
  buildGisMapLayers,
  buildGisSymbolImages,
  buildHighlightLayers,
  buildLineLabelLayers,
  buildRegionNodeLayers,
  buildSpanLayers,
  GIS_BRAND_COLOR,
  GIS_BRAND_STRONG_COLOR,
  GIS_EMERGENCY_SEVERITY,
  GIS_FOCUS_ZOOM,
  GIS_HALO_OPACITY,
  GIS_LINE_COLOR,
  GIS_LINE_WIDTH_FACTORS,
  GIS_SEVERITY_COLORS,
  GIS_SEVERITY_LABELS,
  GIS_SEVERITY_LEVELS,
  GIS_SEVERITY_TEXT_COLORS,
  GIS_SYMBOL_IMAGE_IDS,
  GIS_SYMBOL_OUTLINE_COLOR,
  GIS_TOWER_NORMAL_FILL,
  GIS_TOWER_NORMAL_STROKE,
  GIS_TOWER_RADIUS_BUMP_PX,
  GIS_WARD_LINE_OPACITY,
  GIS_WARD_LINE_WIDTH_PX,
  GIS_ZOOM_BANDS,
  gisSymbolImageId,
  lineBadgeLabel,
  maxSeverityLevel,
  regionAbbreviation,
  severityLevel,
  shortLineCode,
  SPAN_HIT_WIDTH_PX,
  spanLayerWidthExpression,
  wardShortName,
  zoomBandFor,
} from './gis-style';

/**
 * FE-REQ-207-gis-anchor bản chốt (Human Owner mockup 2026-12-07) — hàm thuần: tầng zoom, màu, ảnh ký hiệu, layer.
 * Thay các case G2/G3/G4 cũ theo acceptance §2 (tầng 9/12/14, màu ký hiệu #ea580c/#b91c1c, 9 ảnh nút/thẻ).
 */

type Layer = LayerSpecification & {
  layout?: Record<string, unknown>;
  paint?: Record<string, unknown>;
  filter?: unknown;
};

interface RgbaImage {
  readonly id: string;
  readonly width: number;
  readonly height: number;
  readonly data: ArrayLike<number>;
}

function hexToRgb(hex: string): [number, number, number] {
  const value = hex.replace('#', '');
  return [0, 2, 4].map((start) => parseInt(value.slice(start, start + 2), 16)) as [
    number,
    number,
    number,
  ];
}

function hexToHue(hex: string): number {
  const [r, g, b] = hexToRgb(hex).map((channel) => channel / 255);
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

function pixel(image: RgbaImage, x: number, y: number): [number, number, number, number] {
  const offset = (y * image.width + x) * 4;
  return [
    image.data[offset],
    image.data[offset + 1],
    image.data[offset + 2],
    image.data[offset + 3],
  ];
}

/** Màu dải ngoài cùng: pixel đặc đầu tiên trên hàng giữa, quét từ trái. */
function outerColor(image: RgbaImage): [number, number, number] {
  const row = Math.floor(image.height / 2);
  for (let x = 0; x < image.width; x += 1) {
    const [r, g, b, a] = pixel(image, x, row);
    if (a === 255) return [r, g, b];
  }
  throw new Error(`${image.id}: hàng giữa không có pixel đặc`);
}

function centerColor(image: RgbaImage): [number, number, number] {
  const [r, g, b] = pixel(image, Math.floor(image.width / 2), Math.floor(image.height / 2));
  return [r, g, b];
}

function expectColor(actual: [number, number, number], hex: string): void {
  const expected = hexToRgb(hex);
  actual.forEach((channel, index) => {
    expect(Math.abs(channel - expected[index]), `${actual} ≈ ${hex}`).toBeLessThanOrEqual(3);
  });
}

function byId(layers: readonly LayerSpecification[], suffix: string): Layer {
  const layer = layers.find((item) => item.id.endsWith(suffix));
  if (!layer) throw new Error(`missing layer ${suffix}`);
  return layer as Layer;
}

function image(id: string): RgbaImage {
  const found = buildGisSymbolImages().find((item) => item.id === id);
  if (!found) throw new Error(`missing image ${id}`);
  return found;
}

describe('FE-REQ-207 FR-002 2 mức lỗi', () => {
  it('severityLevel theo ngưỡng BE IsEmergencySeverity (≥ 4)', () => {
    expect(GIS_EMERGENCY_SEVERITY).toBe(4);
    expect([4.5, 4, 3.9, 3, 0, null].map((value) => severityLevel(value))).toEqual([
      'emergency',
      'emergency',
      'watch',
      'watch',
      'none',
      'none',
    ]);
  });

  it('chỉ 2 mức, nhãn "Cần theo dõi" / "Khẩn cấp"; không còn Thấp/Trung bình/Cao', () => {
    expect(GIS_SEVERITY_LEVELS).toEqual(['watch', 'emergency']);
    expect(GIS_SEVERITY_LABELS).toEqual({ watch: 'Cần theo dõi', emergency: 'Khẩn cấp' });
    const exported = Object.keys(gisStyle);
    expect(exported).not.toContain('GIS_SEVERITY_LOW');
    expect(JSON.stringify(GIS_SEVERITY_LABELS)).not.toMatch(/Thấp|Trung bình|Cao/);
  });

  it('maxSeverityLevel bỏ null, lấy mức cao nhất; rỗng → null', () => {
    expect(maxSeverityLevel([])).toBeNull();
    expect(maxSeverityLevel([null, null])).toBeNull();
    expect(maxSeverityLevel(['watch', null])).toBe('watch');
    expect(maxSeverityLevel(['watch', 'emergency', null])).toBe('emergency');
  });
});

describe('FE-REQ-207 FR-009 4 tầng zoom (nửa mở)', () => {
  it('GIS_ZOOM_BANDS = tỉnh < 9, phường 9 – < 12, tuyến 12 – < 14, cột ≥ 14', () => {
    expect(GIS_ZOOM_BANDS).toEqual({ provinceMax: 9, wardMax: 12, lineMax: 14 });
  });

  it('zoomBandFor tại các ranh giới', () => {
    expect(zoomBandFor(5)).toBe('province');
    expect(zoomBandFor(8.9)).toBe('province');
    expect(zoomBandFor(9)).toBe('ward');
    expect(zoomBandFor(11.9)).toBe('ward');
    expect(zoomBandFor(12)).toBe('line');
    expect(zoomBandFor(13.9)).toBe('line');
    expect(zoomBandFor(14)).toBe('tower');
    expect(zoomBandFor(18)).toBe('tower');
  });

  it('nút Tỉnh maxzoom 9; nút Phường 9 – 12; lọc theo level', () => {
    const layers = buildRegionNodeLayers('nodes', { withText: true });
    const province = byId(layers, '-province');
    const ward = byId(layers, '-ward');
    expect(province.type).toBe('symbol');
    expect(province.minzoom ?? 0).toBe(0);
    expect(province.maxzoom).toBe(9);
    expect(ward.minzoom).toBe(9);
    expect(ward.maxzoom).toBe(12);
    expect(JSON.stringify(province.filter)).toContain('province');
    expect(JSON.stringify(ward.filter)).toContain('ward');
  });

  it('tầng Phường: dây mảnh mờ 1.5px opacity 0.35 (9 – 12); tầng Tuyến/Cột: dây rõ + vùng bấm từ 12', () => {
    expect(GIS_WARD_LINE_WIDTH_PX).toBe(1.5);
    expect(GIS_WARD_LINE_OPACITY).toBe(0.35);
    const spans = buildSpanLayers('spans');
    const faint = byId(spans, '-ward');
    expect(faint.type).toBe('line');
    expect(faint.minzoom).toBe(9);
    expect(faint.maxzoom).toBe(12);
    expect(faint.paint?.['line-width']).toBe(GIS_WARD_LINE_WIDTH_PX);
    expect(faint.paint?.['line-opacity']).toBe(GIS_WARD_LINE_OPACITY);
    const lines = byId(spans, '-lines');
    const hit = byId(spans, '-hit');
    expect(lines.minzoom).toBe(12);
    expect(hit.minzoom).toBe(12);
    expect(SPAN_HIT_WIDTH_PX).toBe(12);
    expect(hit.paint?.['line-width']).toBe(SPAN_HIT_WIDTH_PX);
    expect(hit.paint?.['line-opacity']).toBe(0);
  });

  it('thẻ số lộ 12 – 14; chấm cột từ 12; nhãn VT từ 14, né chồng, cột lỗi giữ nhãn (symbol-sort-key)', () => {
    const badge = byId(buildLineLabelLayers('badges', { withText: true }), '-badges');
    expect(badge.minzoom).toBe(12);
    expect(badge.maxzoom).toBe(14);
    const towers = buildAssetTowerLayers('towers', { withText: true });
    const points = byId(towers, '-points');
    const labels = byId(towers, '-labels');
    expect(points.type).toBe('circle');
    expect(points.minzoom).toBe(12);
    expect(labels.type).toBe('symbol');
    expect(labels.minzoom).toBe(14);
    expect(labels.layout?.['text-allow-overlap']).toBe(false);
    expect(labels.layout?.['symbol-sort-key']).toEqual(['get', 'sortKey']);
  });

  it('nút và thẻ số lộ né chồng, ưu tiên lỗi nặng (sortKey), ảnh theo feature', () => {
    const symbols = [
      byId(buildRegionNodeLayers('nodes', { withText: true }), '-province'),
      byId(buildRegionNodeLayers('nodes', { withText: true }), '-ward'),
      byId(buildLineLabelLayers('badges', { withText: true }), '-badges'),
    ];
    for (const layer of symbols) {
      expect(layer.layout?.['icon-image']).toEqual(['get', 'icon']);
      expect(layer.layout?.['icon-allow-overlap']).toBe(false);
      expect(layer.layout?.['text-allow-overlap']).toBe(false);
      expect(layer.layout?.['symbol-sort-key']).toEqual(['get', 'sortKey']);
    }
    expect(symbols[2].layout?.['icon-rotation-alignment']).toBe('viewport');
    expect(symbols[2].layout?.['text-field']).toEqual(['get', 'badge']);
    expect(symbols[0].layout?.['text-field']).toEqual(['get', 'label']);
  });

  it('nền schematic (không glyph) không có layer chữ', () => {
    const json = JSON.stringify(buildGisMapLayers({ withText: false }));
    expect(json).not.toContain('text-field');
  });
});

describe('FE-REQ-207 FR-012 bảng màu ký hiệu', () => {
  it('hằng màu khớp bản chốt', () => {
    expect(GIS_LINE_COLOR).toBe('#7c3aed');
    expect(GIS_SEVERITY_COLORS).toEqual({ watch: '#ea580c', emergency: '#b91c1c' });
    expect(GIS_SEVERITY_TEXT_COLORS).toEqual({ watch: '#b45309', emergency: '#b91c1c' });
    expect(GIS_SYMBOL_OUTLINE_COLOR).toBe('#1e293b');
    expect(GIS_BRAND_COLOR).toBe('#1d4f91');
    expect(GIS_BRAND_STRONG_COLOR).toBe('#123b73');
  });

  it('cột bình thường: nền trắng, viền tím', () => {
    expect(GIS_TOWER_NORMAL_FILL).toBe('#ffffff');
    expect(GIS_TOWER_NORMAL_STROKE).toBe(GIS_LINE_COLOR);
  });

  it('cột lỗi to hơn cột thường; Khẩn cấp to nhất', () => {
    expect(GIS_TOWER_RADIUS_BUMP_PX.none).toBe(0);
    expect(GIS_TOWER_RADIUS_BUMP_PX.watch).toBeGreaterThan(0);
    expect(GIS_TOWER_RADIUS_BUMP_PX.emergency).toBeGreaterThan(GIS_TOWER_RADIUS_BUMP_PX.watch);
  });

  it('layer cột đọc nền/viền/độ dày viền từ feature; Khẩn cấp có vòng ngoài tối (hình bia)', () => {
    const towers = buildAssetTowerLayers('towers', { withText: true });
    const points = byId(towers, '-points');
    expect(points.paint?.['circle-color']).toEqual(['get', 'fill']);
    expect(points.paint?.['circle-stroke-color']).toEqual(['get', 'stroke']);
    expect(points.paint?.['circle-stroke-width']).toEqual(['get', 'strokeWidth']);
    const ring = byId(towers, '-ring');
    expect(ring.type).toBe('circle');
    expect(JSON.stringify(ring.filter)).toContain('emergency');
    expect(ring.paint?.['circle-color']).toBe(GIS_SYMBOL_OUTLINE_COLOR);
    // Vòng tối vẽ dưới chấm cột.
    expect(towers.indexOf(ring as LayerSpecification)).toBeLessThan(
      towers.indexOf(points as LayerSpecification),
    );
  });

  it('dây: hệ số rộng 1 / 1.6 / 2; rộng z12:2 → z15:3.5 nhân widthFactor', () => {
    expect(GIS_LINE_WIDTH_FACTORS).toEqual({ none: 1, watch: 1.6, emergency: 2 });
    expect(spanLayerWidthExpression()).toEqual([
      'interpolate',
      ['linear'],
      ['zoom'],
      12,
      ['*', 2, ['get', 'widthFactor']],
      15,
      ['*', 3.5, ['get', 'widthFactor']],
    ]);
    const lines = byId(buildSpanLayers('spans'), '-lines');
    expect(lines.paint?.['line-color']).toEqual(['get', 'color']);
    expect(lines.paint?.['line-width']).toEqual(spanLayerWidthExpression());
  });

  it('quầng sáng hover/chọn: màu brand, opacity ~0.35, nét rộng; vẽ dưới dây và cột', () => {
    expect(GIS_HALO_OPACITY).toBe(0.35);
    const halo = buildHighlightLayers('halo');
    const haloLine = byId(halo, '-line');
    const haloPoint = byId(halo, '-point');
    expect(haloLine.paint?.['line-color']).toBe(GIS_BRAND_COLOR);
    expect(haloLine.paint?.['line-opacity']).toBe(GIS_HALO_OPACITY);
    expect(Number(haloLine.paint?.['line-width'])).toBeGreaterThanOrEqual(10);
    expect(haloPoint.paint?.['circle-color']).toBe(GIS_BRAND_COLOR);
    expect(haloPoint.paint?.['circle-opacity']).toBe(GIS_HALO_OPACITY);
    const ids = buildGisMapLayers({ withText: true }).map((layer) => layer.id);
    const indexOf = (suffix: string) => ids.findIndex((id) => id.endsWith(suffix));
    for (const haloSuffix of ['halo-line', 'halo-point']) {
      expect(indexOf(haloSuffix)).toBeGreaterThanOrEqual(0);
      expect(indexOf(haloSuffix)).toBeLessThan(indexOf('spans-lines'));
      expect(indexOf(haloSuffix)).toBeLessThan(indexOf('towers-points'));
    }
    // Nút và thẻ số lộ nằm trên cùng.
    expect(indexOf('nodes-province')).toBeGreaterThan(indexOf('towers-points'));
    expect(indexOf('badges-badges')).toBeGreaterThan(indexOf('spans-lines'));
  });

  it('không lỗi → ký hiệu trung tính (HC-04): dây/cột/nút không thuộc họ đỏ/cam/vàng', () => {
    expect(isWarmHue(GIS_LINE_COLOR)).toBe(false);
    expect(isWarmHue(GIS_TOWER_NORMAL_STROKE)).toBe(false);
    expect(isWarmHue(GIS_BRAND_COLOR)).toBe(false);
  });
});

describe('FE-REQ-207 FR-012 9 ảnh nút/thẻ sinh trong code (HC-01 ngoại lệ addImage)', () => {
  it('3 loại × 3 trạng thái; id ổn định', () => {
    expect(gisSymbolImageId('province', 'none')).toBe('gis-province-none');
    expect(gisSymbolImageId('badge', 'emergency')).toBe('gis-badge-emergency');
    expect([...GIS_SYMBOL_IMAGE_IDS].sort()).toEqual(
      ['province', 'ward', 'badge']
        .flatMap((kind) => ['none', 'watch', 'emergency'].map((grade) => `gis-${kind}-${grade}`))
        .sort(),
    );
    const images = buildGisSymbolImages();
    expect(images.map((item) => item.id).sort()).toEqual([...GIS_SYMBOL_IMAGE_IDS].sort());
    for (const item of images) {
      expect(item.data.length).toBe(item.width * item.height * 4);
    }
  });

  it('nút Tỉnh ~42px: nền brand, viền trắng; có lỗi → vòng ngoài màu mức', () => {
    const none = image('gis-province-none');
    expect(none.width).toBe(none.height);
    expect(none.width).toBeGreaterThanOrEqual(40);
    expect(none.width).toBeLessThanOrEqual(52);
    expectColor(centerColor(none), GIS_BRAND_COLOR);
    expectColor(outerColor(none), '#ffffff');
    expect(pixel(none, 0, 0)[3]).toBe(0);
    expectColor(outerColor(image('gis-province-emergency')), GIS_SEVERITY_COLORS.emergency);
    expectColor(outerColor(image('gis-province-watch')), GIS_SEVERITY_COLORS.watch);
    expectColor(centerColor(image('gis-province-emergency')), GIS_BRAND_COLOR);
  });

  it('nút Phường ~34px: nền trắng, viền brand; có lỗi → viền màu mức', () => {
    const none = image('gis-ward-none');
    expect(none.width).toBe(none.height);
    expect(none.width).toBeGreaterThanOrEqual(32);
    expect(none.width).toBeLessThanOrEqual(38);
    expectColor(centerColor(none), '#ffffff');
    expectColor(outerColor(none), GIS_BRAND_COLOR);
    expectColor(outerColor(image('gis-ward-watch')), GIS_SEVERITY_COLORS.watch);
    expectColor(outerColor(image('gis-ward-emergency')), GIS_SEVERITY_COLORS.emergency);
  });

  it('thẻ số lộ ~40×20 bo góc: nền trắng, viền tím; có lỗi → viền màu mức; góc trong suốt', () => {
    const none = image('gis-badge-none');
    expect(none.width).toBeGreaterThanOrEqual(38);
    expect(none.width).toBeLessThanOrEqual(44);
    expect(none.height).toBeGreaterThanOrEqual(18);
    expect(none.height).toBeLessThanOrEqual(22);
    expectColor(centerColor(none), '#ffffff');
    expectColor(outerColor(none), GIS_LINE_COLOR);
    expect(pixel(none, 0, 0)[3]).toBe(0);
    expectColor(outerColor(image('gis-badge-watch')), GIS_SEVERITY_COLORS.watch);
    expectColor(outerColor(image('gis-badge-emergency')), GIS_SEVERITY_COLORS.emergency);
  });

  it('chữ nút: Tỉnh trắng, Phường brand; chữ thẻ số lộ brand đậm', () => {
    const nodes = buildRegionNodeLayers('nodes', { withText: true });
    expect(byId(nodes, '-province').paint?.['text-color']).toBe('#ffffff');
    expect(byId(nodes, '-ward').paint?.['text-color']).toBe(GIS_BRAND_COLOR);
    const badge = byId(buildLineLabelLayers('badges', { withText: true }), '-badges');
    expect(badge.paint?.['text-color']).toBe(GIS_BRAND_STRONG_COLOR);
  });
});

describe('FE-REQ-207 FR-005 / HC-01 không cluster, không icon lỗi, không URL ngoài', () => {
  it('gis-style không export builder cluster / icon lỗi / ảnh SDF cũ', () => {
    const exported = Object.keys(gisStyle);
    for (const name of [
      'buildTowerClusterSource',
      'buildTowerLayers',
      'buildDefectLayers',
      'buildDefectIconImage',
      'defectIconImageId',
      'summarizeTowerDefects',
      'buildRegionNodeIcon',
      'buildLineBadgeIcon',
    ]) {
      expect(exported).not.toContain(name);
    }
  });

  it('icon-image chỉ trỏ tới 9 ảnh nút/thẻ; không cluster; không http(s)://', () => {
    const layers = buildGisMapLayers({ withText: true });
    const json = JSON.stringify(layers);
    expect(json).not.toContain('cluster');
    expect(json).not.toMatch(/https?:\/\//);
    const iconLayers = layers.filter((layer) => (layer as Layer).layout?.['icon-image']);
    expect(iconLayers.map((layer) => layer.id).sort()).toEqual(
      ['badges-badges', 'nodes-province', 'nodes-ward'].map((id) => `gis-${id}`).sort(),
    );
  });
});

describe('FE-REQ-207 FR-022 viết tắt vùng', () => {
  it('bỏ tiền tố Thành phố / TP. / Tỉnh / Phường / Xã, bỏ dấu, chữ cái đầu', () => {
    expect(regionAbbreviation('TP. Hồ Chí Minh')).toBe('HCM');
    expect(regionAbbreviation('Tp. Hồ Chí Minh')).toBe('HCM');
    expect(regionAbbreviation('TP Hồ Chí Minh')).toBe('HCM');
    expect(regionAbbreviation('Thành phố Thủ Đức')).toBe('TD');
    expect(regionAbbreviation('Thành phố Hồ Chí Minh')).toBe('HCM');
    expect(regionAbbreviation('Tỉnh Bình Dương')).toBe('BD');
    expect(regionAbbreviation('Phường Bến Nghé')).toBe('BN');
    expect(regionAbbreviation('Phường Thạnh Mỹ Tây')).toBe('TMT');
    expect(regionAbbreviation('Xã Đức Hòa')).toBe('DH');
  });

  it('bỏ phần trong ngoặc; 1 từ → 3 chữ cái; số giữ nguyên; rỗng → ""', () => {
    expect(regionAbbreviation('Tân Định (cũ)')).toBe('TD');
    expect(regionAbbreviation('Phường Bình Thạnh (khu Bình Thạnh cũ)')).toBe('BT');
    expect(regionAbbreviation('Phường Trống')).toBe('TRO');
    expect(regionAbbreviation('Phường 12')).toBe('12');
    expect(regionAbbreviation('')).toBe('');
  });

  it('trùng trong cùng cấp cha → TH, TH2 theo tên; khác cha giữ nguyên', () => {
    const result = assignRegionAbbreviations([
      { id: 'b', name: 'Phường Tân Hưng', groupKey: 'p1' },
      { id: 'a', name: 'Phường Tân Hòa', groupKey: 'p1' },
      { id: 'd', name: 'Xã Tân Hiệp', groupKey: 'p2' },
    ]);
    expect(result.get('a')).toBe('TH');
    expect(result.get('b')).toBe('TH2');
    expect(result.get('d')).toBe('TH');
  });

  it('wardShortName: Phường → "P.", Xã → "X.", Thành phố → "TP."; tên khác giữ nguyên', () => {
    expect(wardShortName('Phường Thạnh Mỹ Tây')).toBe('P. Thạnh Mỹ Tây');
    expect(wardShortName('Xã Long Hòa')).toBe('X. Long Hòa');
    expect(wardShortName('Thành phố Hồ Chí Minh')).toBe('TP. Hồ Chí Minh');
    expect(wardShortName('Tỉnh Bình Dương')).toBe('Tỉnh Bình Dương');
    expect(wardShortName('')).toBe('');
  });
});

describe('FE-REQ-207 FR-023 số lộ', () => {
  it('lineBadgeLabel: nhóm số cuối; sai mẫu → 4 ký tự cuối', () => {
    expect(lineBadgeLabel('LN-110-HCM-182')).toBe('182');
    expect(lineBadgeLabel('LN-110-BD-010')).toBe('010');
    expect(lineBadgeLabel('TUYEN_NAM')).toBe('_NAM');
    expect(lineBadgeLabel('AB')).toBe('AB');
    expect(lineBadgeLabel('')).toBe('');
  });

  it('shortLineCode bỏ tiền tố LN-<kV>- (dòng Điểm nóng); sai mẫu giữ nguyên', () => {
    expect(shortLineCode('LN-110-HCM-171')).toBe('HCM-171');
    expect(shortLineCode('LN-220-BD-010')).toBe('BD-010');
    expect(shortLineCode('TUYEN_NAM')).toBe('TUYEN_NAM');
  });
});

describe('FE-REQ-207 FR-013 zoom gần khi bấm đúp / chọn điểm nóng', () => {
  it('GIS_FOCUS_ZOOM ≥ 15 (tầng Cột)', () => {
    expect(GIS_FOCUS_ZOOM).toBeGreaterThanOrEqual(15);
    expect(zoomBandFor(GIS_FOCUS_ZOOM)).toBe('tower');
  });
});
