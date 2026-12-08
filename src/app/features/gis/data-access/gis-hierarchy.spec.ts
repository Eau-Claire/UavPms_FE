import { describe, expect, it } from 'vitest';
import type { RegionLookup } from '../../../models/assets.models';
import type { GisAnomalyFeature, GisLine, GisSpan, GisTower } from './gis-api';
import {
  buildGisHierarchy,
  GisHierarchyInput,
  HISTORY_PAGE_SIZE,
  isOpenAnomalyStatus,
  lineMidpoint,
  pageItems,
  searchGisAssets,
  summarizeScope,
} from './gis-hierarchy';

/** FE-REQ-207-gis-anchor — gộp Tỉnh → Phường → Tuyến, lan mức lỗi, tóm tắt thẻ. Dữ liệu synthetic, tọa độ giả. */

const REGIONS: RegionLookup[] = [
  { id: 'p1', name: 'Thành phố Hồ Chí Minh', code: 'HCM', parentId: null, type: 'City' },
  { id: 'p2', name: 'Tỉnh Bình Dương', code: 'BD', parentId: null, type: 'Province' },
  { id: 'w1', name: 'Phường Bình Thạnh', code: 'HCM-BT', parentId: 'p1', type: 'Ward' },
  { id: 'w2', name: 'Phường Tân Sơn Nhất Mới', code: 'HCM-TSN', parentId: 'p1', type: 'Ward' },
  // Q2: vùng cha không nằm trong GET /regions của user → coi như cấp 1.
  { id: 'w3', name: 'Xã Long Hòa', code: 'BD-LH', parentId: 'p-hidden', type: 'Ward' },
  { id: 'w4', name: 'Phường Trống', code: 'HCM-TR', parentId: 'p1', type: 'Ward' },
];

function tower(
  id: string,
  regionId: string,
  lineId: string | undefined,
  seq: number,
  lng: number,
  lat: number,
): GisTower {
  return {
    id,
    towerCode: id.toUpperCase().replace('T', 'VT0'),
    regionId,
    latitude: lat,
    longitude: lng,
    transmissionLineId: lineId,
    sequenceOrder: seq,
  };
}

function line(id: string, regionId: string, lineCode: string, name: string): GisLine {
  return { id, regionId, lineCode, name, voltageKv: 110 };
}

function span(
  id: string,
  lineId: string,
  from: string,
  to: string,
  length: number | null,
  open: number,
  max: number | null,
): GisSpan {
  return {
    id,
    transmissionLineId: lineId,
    fromTowerId: from,
    toTowerId: to,
    spanCode: `${lineId}:${from}-${to}`,
    sequenceOrder: 1,
    lengthMeters: length,
    openAnomalyCount: open,
    maxSeverity: max,
    coordinates: [
      [106.7, 10.8],
      [106.71, 10.81],
    ],
  };
}

function anomaly(
  id: string,
  target: 'Tower' | 'Span',
  assetId: string,
  severity: number,
  status: string,
  detectedAt: string,
  anchor: readonly [number, number] = [106.7, 10.8],
): GisAnomalyFeature {
  return {
    id,
    anomalyId: id,
    towerId: target === 'Tower' ? assetId : undefined,
    towerCode: '',
    spanId: target === 'Span' ? assetId : undefined,
    spanCode: target === 'Span' ? `code-${assetId}` : undefined,
    targetAssetType: target,
    category: id === 'a3' ? 'Lỗi a3' : 'Nứt sứ',
    severity,
    latitude: 10.8,
    longitude: 106.7,
    anchorLatitude: anchor[1],
    anchorLongitude: anchor[0],
    status,
    detectedAt,
  };
}

const T4_AT = [106.76, 10.86] as const;
const S1_AT = [106.705, 10.805] as const;

function input(): GisHierarchyInput {
  const anomalies = [
    anomaly('a1', 'Tower', 't4', 3, 'Pending', '2026-12-01T00:00:00Z', T4_AT),
    anomaly('a2', 'Tower', 't1', 1, 'Resolved', '2026-11-01T00:00:00Z'),
    anomaly('a3', 'Span', 's1', 4.5, 'Confirmed', '2026-12-02T00:00:00Z', S1_AT),
    anomaly('a4', 'Tower', 't5', 4.5, 'Rejected', '2026-11-05T00:00:00Z'),
    anomaly('a5', 'Tower', 't4', 2, 'InReview', '2026-12-03T00:00:00Z', T4_AT),
    anomaly('a6', 'Span', 's1', 3, 'Resolved', '2026-11-10T00:00:00Z'),
  ];
  return {
    regions: REGIONS,
    towers: [
      tower('t1', 'w1', 'l1', 1, 106.7, 10.8),
      tower('t2', 'w1', 'l1', 2, 106.72, 10.82),
      tower('t3', 'w2', 'l1', 3, 106.74, 10.84),
      tower('t4', 'w2', 'l2', 1, 106.76, 10.86),
      tower('t5', 'w3', 'l3', 1, 106.6, 11.0),
      // Q2: cột gắn thẳng vùng cấp 1 → chỉ tính ở nút Tỉnh.
      tower('t7', 'p2', 'l4', 1, 106.65, 11.1),
    ],
    lines: [
      line('l1', 'w1', 'LN-110-HCM-182', 'Tuyến 182'),
      line('l2', 'w2', 'LN-110-HCM-171', 'Tuyến 171'),
      line('l3', 'w3', 'LN-110-BD-010', 'Tuyến Long Hòa'),
      line('l4', 'p2', 'LN-110-BD-020', 'Tuyến Bình Dương'),
    ],
    spans: [span('s1', 'l1', 't1', 't2', 300, 1, 4.5), span('s2', 'l1', 't2', 't3', 250, 0, null)],
    anomalies,
    ...{ emergencyCategories: new Set(['lỗi a3']) },
    isOpen: (item) => isOpenAnomalyStatus(item.status),
  };
}

describe('FE-REQ-207 FR-001 lỗi mở', () => {
  it('Resolved / Rejected / Dismissed là đóng (không phân biệt hoa thường); còn lại mở', () => {
    expect(isOpenAnomalyStatus('Pending')).toBe(true);
    expect(isOpenAnomalyStatus('InReview')).toBe(true);
    expect(isOpenAnomalyStatus('Confirmed')).toBe(true);
    expect(isOpenAnomalyStatus('Resolved')).toBe(false);
    expect(isOpenAnomalyStatus('rejected')).toBe(false);
    expect(isOpenAnomalyStatus('Dismissed')).toBe(false);
  });
});

describe('FR-036 phân loại theo danh mục, không dùng điểm', () => {
  it('ghép tên chuẩn hóa; lỗi thiếu danh mục là thông thường, lỗi đóng không tô', () => {
    const data = input();
    const anomalies = data.anomalies.map((item) => item.id === 'a3'
      ? { ...item, category: ' LỖI A3 ', severity: 0 }
      : { ...item, severity: 5 });
    const levels = buildGisHierarchy({ ...data, anomalies });
    expect(levels.towerLevels.get('t4')).toBe('watch');
    expect(levels.towerLevels.has('t1')).toBe(false);
    expect(levels.towerLevels.has('t2')).toBe(false);
    expect(levels.towerLevels.has('t5')).toBe(false);
    expect(levels.spanLevels.get('s1')).toBe('emergency');
    expect(levels.spanLevels.has('s2')).toBe(false);
  });

  it('maxSeverity và bộ đếm không thay thế các lỗi span thực tế', () => {
    const data = input();
    const levels = buildGisHierarchy({ ...data, anomalies: [] });
    expect(levels.spanLevels.size).toBe(0);
  });
});

describe('FE-REQ-207 FR-004 / FR-008 gộp Tỉnh → Phường → Tuyến', () => {
  it('Q3: tuyến qua 2 phường được tính ở cả 2 phường', () => {
    const hierarchy = buildGisHierarchy(input());
    const w1 = hierarchy.wards.find((node) => node.id === 'w1')!;
    const w2 = hierarchy.wards.find((node) => node.id === 'w2')!;
    expect(w1.lineIds).toEqual(['l1']);
    expect([...w2.lineIds].sort()).toEqual(['l1', 'l2']);
    expect(w1.parentId).toBe('p1');
    expect(w1.severity).toBe('emergency');
    expect(w2.severity).toBe('watch');
  });

  it('nút phường đặt tại tâm các cột của phường; phường không có cột → không có nút', () => {
    const hierarchy = buildGisHierarchy(input());
    const w1 = hierarchy.wards.find((node) => node.id === 'w1')!;
    expect(w1.center[0]).toBeCloseTo(106.71, 6);
    expect(w1.center[1]).toBeCloseTo(10.81, 6);
    expect(hierarchy.wards.some((node) => node.id === 'w4')).toBe(false);
  });

  it('FR-037 nhóm trực tiếp theo regionId khi thiếu metadata cha', () => {
    const data = input();
    const hierarchy = buildGisHierarchy({ ...data, regions: REGIONS.filter((r) => r.type === 'Ward') });
    expect(hierarchy.wards.find((node) => node.id === 'p2')).toMatchObject({ towerIds: ['t7'], label: '—' });
    expect(hierarchy.wards.find((node) => node.id === 'w3')).toMatchObject({ towerIds: ['t5'], label: 'LH' });
  });

  it('G2 (góp ý UI 2026-12-07): nhãn nút chỉ là viết tắt, giữ tên đầy đủ cho chú giải/tooltip', () => {
    const hierarchy = buildGisHierarchy(input());
    const w1 = hierarchy.wards.find((node) => node.id === 'w1')!;
    const w2 = hierarchy.wards.find((node) => node.id === 'w2')!;
    const longHoa = hierarchy.wards.find((node) => node.id === 'w3')!;
    expect(w1).toMatchObject({ label: 'BT', name: 'Phường Bình Thạnh' });
    expect(w2).toMatchObject({ label: 'TSNM', name: 'Phường Tân Sơn Nhất Mới' });
    expect(longHoa.label).toBe('LH');
  });

  it('tuyến: phường đi qua, mức, thẻ đặt ở điểm giữa theo chiều dài span (G3), tổng chiều dài', () => {
    const hierarchy = buildGisHierarchy(input());
    const l1 = hierarchy.lines.find((node) => node.id === 'l1')!;
    expect([...l1.wardIds].sort()).toEqual(['w1', 'w2']);
    expect(l1.severity).toBe('emergency');
    // s1 300 m + s2 250 m → nửa = 275 m, nằm trong s1 tại 275/300 quãng [106.70,10.80]→[106.71,10.81].
    expect(l1.center![0]).toBeCloseTo(106.70917, 4);
    expect(l1.center![1]).toBeCloseTo(10.80917, 4);
    // Tuyến không có span → giữ cột giữa theo sequenceOrder.
    const l2 = hierarchy.lines.find((node) => node.id === 'l2')!;
    expect(l2.center).toEqual([106.76, 10.86]);
    expect(l1.totalLengthMeters).toBe(550);
    const l3 = hierarchy.lines.find((node) => node.id === 'l3')!;
    expect(l3.severity).toBeNull();
  });
});

describe('FE-REQ-207 G3 điểm giữa tuyến theo chiều dài span', () => {
  const a: [number, number] = [106.0, 10.0];
  const b: [number, number] = [106.1, 10.0];
  const c: [number, number] = [106.1, 10.3];

  it('dùng lengthMeters khi mọi span có: nửa chiều dài rơi vào span thứ 2', () => {
    const point = lineMidpoint([
      { coordinates: [a, b], lengthMeters: 100 },
      { coordinates: [b, c], lengthMeters: 300 },
    ]);
    expect(point![0]).toBeCloseTo(106.1, 6);
    expect(point![1]).toBeCloseTo(10.1, 6);
  });

  it('thiếu lengthMeters → dùng độ dài hình học của mọi span (không trộn đơn vị)', () => {
    const point = lineMidpoint([
      { coordinates: [a, b], lengthMeters: 100 },
      { coordinates: [b, c], lengthMeters: null },
    ]);
    expect(point![0]).toBeCloseTo(106.1, 6);
    expect(point![1]).toBeCloseTo(10.1, 6);
  });

  it('nội suy trong span nhiều đỉnh; không có span → null', () => {
    const point = lineMidpoint([{ coordinates: [a, b, c], lengthMeters: 400 }]);
    expect(point![0]).toBeCloseTo(106.1, 6);
    expect(point![1]).toBeCloseTo(10.1, 6);
    expect(lineMidpoint([])).toBeNull();
  });
});

describe('FE-REQ-207 FR-013 / FR-014 tóm tắt thẻ', () => {
  it('tách Đang mở / Lịch sử (Resolved, Rejected), mới nhất trước', () => {
    const data = input();
    const hierarchy = buildGisHierarchy(data);
    const summary = summarizeScope({ towerIds: ['t1', 't2', 't3', 't4'], spanIds: ['s1', 's2'], lineIds: ['l1', 'l2'] }, data, hierarchy);
    expect(summary.open.map((item) => item.id)).toEqual(['a5', 'a3', 'a1']);
    expect(summary.history.map((item) => item.id)).toEqual(['a6', 'a2']);
    const longHoa = hierarchy.wards.find((node) => node.id === 'w3')!;
    expect(summarizeScope(longHoa, data, hierarchy).history.map((item) => item.id)).toEqual(['a4']);
  });

  it('thẻ Khoảng cột: chỉ lỗi của dây đó', () => {
    const data = input();
    const hierarchy = buildGisHierarchy(data);
    const summary = summarizeScope(
      { towerIds: [], spanIds: ['s1'], lineIds: ['l1'] },
      data,
      hierarchy,
    );
    expect(summary.open.map((item) => item.id)).toEqual(['a3']);
    expect(summary.history.map((item) => item.id)).toEqual(['a6']);
  });

  it('phân trang lịch sử 10 dòng/trang', () => {
    expect(HISTORY_PAGE_SIZE).toBe(10);
    const items = Array.from({ length: 23 }, (_, index) => index);
    expect(pageItems(items, 1)).toEqual({ items: items.slice(0, 10), page: 1, totalPages: 3 });
    expect(pageItems(items, 3).items).toEqual([20, 21, 22]);
    expect(pageItems([], 1)).toEqual({ items: [], page: 1, totalPages: 1 });
  });
});

describe('FE-REQ-207 FR-015 lọc 2 cấp', () => {
  it('Tỉnh/Thành: vùng cấp 1 có cột, sắp theo tên; Phường/Xã: phường con có cột', () => {
    const hierarchy = buildGisHierarchy(input());
    expect(hierarchy.wards.map((item) => item.id).sort()).toEqual(['p2', 'w1', 'w2', 'w3']);
  });
});

// FE-REQ-207 bản chốt cuối theo mockup Human Owner 2026-12-07: nhãn tìm kiếm ghép + nhiều từ (FR-021) thay FR-017 cũ.
describe('FE-REQ-207 FR-021 tìm kiếm ghép, nhiều từ, không dấu', () => {
  const ids = (query: string) => {
    const data = input();
    return searchGisAssets(query, data, buildGisHierarchy(data)).map((item) => [item.kind, item.id]);
  };

  it('"VT04 171" (AND nhiều từ) khớp cột VT04 của LN-110-HCM-171, nhãn ghép cột · tuyến · phường', () => {
    const data = input();
    const results = searchGisAssets('VT04 171', data, buildGisHierarchy(data));
    expect(results.map((item) => [item.kind, item.id])).toEqual([['tower', 't4']]);
    expect(results[0].label).toBe('VT04 · LN-110-HCM-171 · P. Tân Sơn Nhất Mới');
  });

  it('khoảng cột: nhãn "VT01–VT02 · mã tuyến"; gõ gạch nối thường vẫn khớp', () => {
    const data = input();
    const results = searchGisAssets('VT01-VT02', data, buildGisHierarchy(data));
    expect(results.map((item) => [item.kind, item.id])).toEqual([['span', 's1']]);
    expect(results[0].label).toBe('VT01–VT02 · LN-110-HCM-182');
  });

  it('tuyến: nhãn "mã · tên"; vùng (tỉnh/phường có cột) đứng trước tuyến, tuyến trước cột và khoảng cột', () => {
    const data = input();
    const results = searchGisAssets('182', data, buildGisHierarchy(data));
    expect(results[0]).toMatchObject({ kind: 'line', id: 'l1', label: 'LN-110-HCM-182 · Tuyến 182' });
    const kinds = results.map((item) => item.kind);
    expect(kinds.indexOf('tower')).toBeGreaterThan(kinds.indexOf('line'));
    expect(kinds.lastIndexOf('tower')).toBeLessThan(kinds.indexOf('span'));
  });

  it('vùng: không dấu, nhãn rút gọn "P. …" / "TP. …"', () => {
    const data = input();
    const hierarchy = buildGisHierarchy(data);
    const ward = searchGisAssets('binh thanh', data, hierarchy);
    expect(ward[0]).toMatchObject({ kind: 'region', id: 'w1', label: 'P. Bình Thạnh' });
    const province = searchGisAssets('ho chi minh', data, hierarchy);
    expect(province).toEqual([]);
    // Phường không có cột không xuất hiện.
    expect(ids('trống')).toEqual([]);
  });

  it('chuỗi rỗng → không kết quả', () => {
    expect(ids('   ')).toEqual([]);
  });
});

describe('FE-REQ-207 FR-002 / FR-013 đếm lỗi mở theo 2 mức trên nút và tuyến', () => {
  it('openCounts của Tỉnh / Phường / Tuyến', () => {
    const hierarchy = buildGisHierarchy(input());
    const find = <T extends { id: string }>(items: readonly T[], id: string) =>
      items.find((item) => item.id === id)!;
    expect(find(hierarchy.wards, 'w1').openCounts).toEqual({ watch: 0, emergency: 1 });
    expect(find(hierarchy.wards, 'w2').openCounts).toEqual({ watch: 2, emergency: 0 });
    expect(find(hierarchy.wards, 'w3').openCounts).toEqual({ watch: 0, emergency: 0 });
    expect(find(hierarchy.lines, 'l1').openCounts).toEqual({ watch: 0, emergency: 1 });
    expect(find(hierarchy.lines, 'l2').openCounts).toEqual({ watch: 2, emergency: 0 });
  });
});
