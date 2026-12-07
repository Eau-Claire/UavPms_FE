import { describe, expect, it } from 'vitest';
import type { RegionLookup } from '../../../models/assets.models';
import type { GisAnomalyFeature, GisLine, GisSpan, GisTower } from './gis-api';
import {
  buildGisHierarchy,
  computeSpanLevels,
  computeTowerLevels,
  GisHierarchyInput,
  HISTORY_PAGE_SIZE,
  isOpenAnomalyStatus,
  lineMidpoint,
  pageItems,
  provinceOptions,
  searchGisAssets,
  summarizeScope,
  wardOptions,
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
): GisAnomalyFeature {
  return {
    id,
    anomalyId: id,
    towerId: target === 'Tower' ? assetId : undefined,
    towerCode: '',
    spanId: target === 'Span' ? assetId : undefined,
    spanCode: target === 'Span' ? `code-${assetId}` : undefined,
    targetAssetType: target,
    category: 'Nứt sứ',
    severity,
    latitude: 10.8,
    longitude: 106.7,
    anchorLatitude: 10.8,
    anchorLongitude: 106.7,
    status,
    detectedAt,
  };
}

function input(): GisHierarchyInput {
  const anomalies = [
    anomaly('a1', 'Tower', 't4', 3, 'Pending', '2026-12-01T00:00:00Z'),
    anomaly('a2', 'Tower', 't1', 1, 'Resolved', '2026-11-01T00:00:00Z'),
    anomaly('a3', 'Span', 's1', 4.5, 'Confirmed', '2026-12-02T00:00:00Z'),
    anomaly('a4', 'Tower', 't5', 4.5, 'Rejected', '2026-11-05T00:00:00Z'),
    anomaly('a5', 'Tower', 't4', 2, 'InReview', '2026-12-03T00:00:00Z'),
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

describe('FE-REQ-207 FR-002 / FR-003 trạng thái cột và khoảng cột', () => {
  it('cột: mức cao nhất của lỗi Tower đang mở; lỗi đóng và lỗi Span không tính', () => {
    const data = input();
    const levels = computeTowerLevels(data.towers, data.anomalies, data.isOpen);
    expect(levels.get('t4')).toBe('watch');
    expect(levels.has('t1')).toBe(false);
    expect(levels.has('t5')).toBe(false);
    // a3 là lỗi Span s1 (t1→t2) — không tô cột.
    expect(levels.has('t2')).toBe(false);
  });

  it('khoảng cột: lấy maxSeverity khi openAnomalyCount > 0', () => {
    const levels = computeSpanLevels(input().spans);
    expect(levels.get('s1')).toBe('emergency');
    expect(levels.has('s2')).toBe(false);
  });
});

describe('FE-REQ-207 FR-004 / FR-008 gộp Tỉnh → Phường → Tuyến', () => {
  it('Tỉnh: đếm tuyến không trùng (Q3), cột, khoảng cột; mức lan từ khoảng cột', () => {
    const hierarchy = buildGisHierarchy(input());
    const hcm = hierarchy.provinces.find((node) => node.id === 'p1')!;
    expect(hcm.level).toBe('province');
    expect([...hcm.lineIds].sort()).toEqual(['l1', 'l2']);
    expect([...hcm.towerIds].sort()).toEqual(['t1', 't2', 't3', 't4']);
    expect([...hcm.spanIds].sort()).toEqual(['s1', 's2']);
    expect(hcm.severity).toBe('emergency');
  });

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

  it('Q2: cột gắn thẳng tỉnh chỉ tính ở Tỉnh; phường thiếu vùng cha → nút cấp 1', () => {
    const hierarchy = buildGisHierarchy(input());
    const bd = hierarchy.provinces.find((node) => node.id === 'p2')!;
    expect(bd.towerIds).toEqual(['t7']);
    expect(hierarchy.wards.some((node) => node.towerIds.includes('t7'))).toBe(false);
    const longHoa = hierarchy.provinces.find((node) => node.id === 'w3')!;
    expect(longHoa.level).toBe('province');
    expect(longHoa.towerIds).toEqual(['t5']);
    expect(longHoa.severity).toBeNull();
    expect(hierarchy.wards.some((node) => node.id === 'w3')).toBe(false);
  });

  it('G2 (góp ý UI 2026-12-07): nhãn nút chỉ là viết tắt, giữ tên đầy đủ cho chú giải/tooltip', () => {
    const hierarchy = buildGisHierarchy(input());
    const w1 = hierarchy.wards.find((node) => node.id === 'w1')!;
    const w2 = hierarchy.wards.find((node) => node.id === 'w2')!;
    const hcm = hierarchy.provinces.find((node) => node.id === 'p1')!;
    const longHoa = hierarchy.provinces.find((node) => node.id === 'w3')!;
    expect(w1).toMatchObject({ label: 'BT', name: 'Phường Bình Thạnh' });
    expect(w2).toMatchObject({ label: 'TSNM', name: 'Phường Tân Sơn Nhất Mới' });
    expect(hcm).toMatchObject({ label: 'HCM', name: 'Thành phố Hồ Chí Minh' });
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
  it('thẻ Tỉnh: đếm, lỗi mở theo 2 mức (G4), tuyến sắp theo mức lỗi giảm dần', () => {
    const data = input();
    const hierarchy = buildGisHierarchy(data);
    const hcm = hierarchy.provinces.find((node) => node.id === 'p1')!;
    const summary = summarizeScope(hcm, data, hierarchy);
    expect(summary).toMatchObject({ lineCount: 2, towerCount: 4, spanCount: 2 });
    expect(summary.openBySeverity).toEqual({ watch: 2, emergency: 1 });
    expect(summary.lines.map((item) => item.id)).toEqual(['l1', 'l2']);
    expect(summary.lines[0]).toMatchObject({
      lineCode: 'LN-110-HCM-182',
      openCount: 1,
      severity: 'emergency',
    });
    expect(summary.lines[1]).toMatchObject({ openCount: 2, severity: 'watch' });
  });

  it('tách Đang mở / Lịch sử (Resolved, Rejected), mới nhất trước', () => {
    const data = input();
    const hierarchy = buildGisHierarchy(data);
    const hcm = hierarchy.provinces.find((node) => node.id === 'p1')!;
    const summary = summarizeScope(hcm, data, hierarchy);
    expect(summary.open.map((item) => item.id)).toEqual(['a5', 'a3', 'a1']);
    expect(summary.history.map((item) => item.id)).toEqual(['a6', 'a2']);
    const longHoa = hierarchy.provinces.find((node) => node.id === 'w3')!;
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
    expect(provinceOptions(hierarchy).map((item) => item.name)).toEqual([
      'Thành phố Hồ Chí Minh',
      'Tỉnh Bình Dương',
      'Xã Long Hòa',
    ]);
    expect(wardOptions(hierarchy, 'p1').map((item) => item.id)).toEqual(['w1', 'w2']);
    expect(wardOptions(hierarchy, 'p2')).toEqual([]);
  });
});

describe('FE-REQ-207 FR-017 tìm kiếm', () => {
  it('tìm mã khoảng cột, mã/tên tuyến, mã cột', () => {
    const data = input();
    expect(searchGisAssets('l1:t1-t2', data).map((item) => [item.kind, item.id])).toEqual([
      ['span', 's1'],
    ]);
    expect(searchGisAssets('182', data).map((item) => [item.kind, item.id])).toEqual([
      ['line', 'l1'],
    ]);
    expect(searchGisAssets('long hòa', data).map((item) => [item.kind, item.id])).toEqual([
      ['line', 'l3'],
    ]);
    expect(searchGisAssets('vt04', data).map((item) => [item.kind, item.id])).toEqual([
      ['tower', 't4'],
    ]);
    expect(searchGisAssets('   ', data)).toEqual([]);
  });
});
