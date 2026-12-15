import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { GisAnomalyFeature, GisTabAnomalyItem, GisTabTicketItem, GisTower } from '../../data-access/gis-api';
import { buildGisHierarchy, isOpenAnomalyStatus } from '../../data-access/gis-hierarchy';
import { buildTowerFeatures, GisTowerPopover } from '../../data-access/gis-map-view';
import { GisDetailPanel } from './gis-detail-panel';

interface CompiledComponentMeta {
  readonly ɵcmp?: {
    readonly styles?: readonly string[];
  };
}

const towerView: GisTowerPopover = {
  kind: 'tower',
  id: 't1',
  code: 'VT-01',
  lineId: 'l1',
  lineCode: 'DZ-110-01',
  placeId: 'w1',
  placeLabel: 'Phường A',
  coordinatesLabel: '10.78, 106.70',
  towerType: 'Cột thép',
  level: 'emergency',
};

const mixedAnomalies: readonly GisTabAnomalyItem[] = [
  {
    id: 'a-open-normal',
    categoryName: 'Rỉ sét nhẹ',
    status: 'Pending',
    isEmergency: false,
    detectedAt: '2026-12-13T10:00:00Z',
  },
  {
    id: 'a-open-emergency',
    categoryName: 'Nứt sứ cách điện',
    status: 'Confirmed',
    isEmergency: true,
    detectedAt: '2026-12-12T08:00:00Z',
  },
  {
    id: 'a-res-resolved',
    categoryName: 'Đứt dây chống sét',
    status: 'Resolved',
    isEmergency: true,
    detectedAt: '2026-12-11T09:00:00Z',
  },
  {
    id: 'a-res-closed',
    categoryName: 'Vật cản hành lang',
    status: 'Closed',
    isEmergency: false,
    detectedAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'a-res-rejected',
    categoryName: 'Bóng đổ giả',
    status: 'Rejected',
    isEmergency: false,
    detectedAt: '2026-12-09T09:00:00Z',
  },
  {
    id: 'a-res-dismissed',
    categoryName: 'Cảnh báo cũ',
    status: 'Dismissed',
    isEmergency: false,
    detectedAt: '2026-12-08T09:00:00Z',
  },
];

const mixedTickets: readonly GisTabTicketItem[] = [
  {
    id: 'tk-open-normal',
    ticketCode: 'PBT-001',
    anomalyId: 'a-open-normal',
    status: 'Open',
    priority: 'Normal',
    description: 'Kiểm tra sơn chống rỉ',
    createdAt: '2026-12-13T10:00:00Z',
  },
  {
    id: 'tk-open-emergency',
    ticketCode: 'PBT-002',
    anomalyId: 'a-open-emergency',
    status: 'InProgress',
    priority: 'Emergency',
    description: 'Thay sứ cách điện khẩn cấp',
    createdAt: '2026-12-12T08:00:00Z',
  },
  {
    id: 'tk-res-closed',
    ticketCode: 'PBT-003',
    anomalyId: 'a-res-resolved',
    status: 'Closed',
    priority: 'Emergency',
    description: 'Đã thay dây chống sét',
    createdAt: '2026-12-11T09:00:00Z',
  },
  {
    id: 'tk-res-resolved',
    ticketCode: 'PBT-004',
    anomalyId: 'a-res-closed',
    status: 'Resolved',
    priority: 'Normal',
    description: 'Đã phát quang',
    createdAt: '2026-12-10T09:00:00Z',
  },
  {
    id: 'tk-res-completed',
    ticketCode: 'PBT-005',
    anomalyId: 'a-res-rejected',
    status: 'Completed',
    priority: 'Normal',
    description: 'Hoàn tất kiểm tra lại',
    createdAt: '2026-12-09T09:00:00Z',
  },
  {
    id: 'tk-res-cancelled',
    ticketCode: 'PBT-006',
    anomalyId: 'a-res-dismissed',
    status: 'Cancelled',
    priority: 'Normal',
    description: 'Hủy phiếu trùng',
    createdAt: '2026-12-08T09:00:00Z',
  },
];

function setupPanel(options: {
  role?: string;
  anomalies?: readonly GisTabAnomalyItem[];
  tickets?: readonly GisTabTicketItem[];
  tab2Error?: string;
} = {}) {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: Auth, useValue: { user: () => ({ role: options.role ?? 'Manager' }) } },
    ],
  });

  const fixture: ComponentFixture<GisDetailPanel> = TestBed.createComponent(GisDetailPanel);
  fixture.componentRef.setInput('view', towerView);
  fixture.componentRef.setInput('activeTab', 'issues');
  fixture.componentRef.setInput('anomalies', options.anomalies ?? mixedAnomalies);
  fixture.componentRef.setInput('tickets', options.tickets ?? mixedTickets);
  if (options.tab2Error) {
    fixture.componentRef.setInput('tab2Error', options.tab2Error);
  }
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement };
}

describe('FE-REQ-245 GisDetailPanel Tab 2 resolved items & GIS color audit PA-C2.2', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-006 + HC-05 (C1): splits open vs resolved counts, orders emergency first, collapses resolved by default, and renders zero .gis-nav-trigger', () => {
    const { fixture, host } = setupPanel();

    expect(host.querySelectorAll('.gis-nav-trigger')).toHaveLength(0);

    const sections = Array.from(host.querySelectorAll('.gis-detail-section'));
    expect(sections).toHaveLength(2);

    for (const section of sections) {
      expect(section.querySelector('.gis-detail-section-title')?.textContent).toContain('2 đang mở · 4 đã xử lý');
      expect(section.querySelectorAll('.gis-detail-item:not(.is-resolved)')).toHaveLength(2);
      expect(section.querySelectorAll('.gis-detail-item.is-resolved')).toHaveLength(0);

      const toggle = section.querySelector<HTMLButtonElement>('.gis-resolved-toggle');
      expect(toggle).not.toBeNull();
      expect(toggle!.getAttribute('aria-expanded')).toBe('false');
      expect(toggle!.textContent).toContain('Đã xử lý (4)');
    }

    const anomalyTitles = Array.from(
      sections[0].querySelectorAll('.gis-detail-item:not(.is-resolved) .gis-detail-item-title'),
    ).map((el) => el.textContent?.trim());
    expect(anomalyTitles).toEqual(['Nứt sứ cách điện', 'Rỉ sét nhẹ']);

    const ticketTitles = Array.from(
      sections[1].querySelectorAll('.gis-detail-item:not(.is-resolved) .gis-detail-item-title'),
    ).map((el) => el.textContent?.trim());
    expect(ticketTitles).toEqual(['PBT-002', 'PBT-001']);

    const anomalyToggle = sections[0].querySelector<HTMLButtonElement>('.gis-resolved-toggle')!;
    anomalyToggle.click();
    fixture.detectChanges();

    expect(anomalyToggle.getAttribute('aria-expanded')).toBe('true');
    const resolvedAnomalies = Array.from(sections[0].querySelectorAll('.gis-detail-item.is-resolved'));
    expect(resolvedAnomalies).toHaveLength(4);
    for (const item of resolvedAnomalies) {
      expect(item.querySelector('.grade-emergency')).toBeNull();
      expect(item.querySelector('.grade-watch')).toBeNull();
      const statusText = item.querySelector('.gis-resolved-status')?.textContent?.trim() ?? '';
      expect(statusText.startsWith('✓ ')).toBe(true);
    }
    expect(resolvedAnomalies[0].querySelector('.gis-resolved-status')?.textContent?.trim()).toBe('✓ Đã khắc phục');

    const ticketToggle = sections[1].querySelector<HTMLButtonElement>('.gis-resolved-toggle')!;
    ticketToggle.click();
    fixture.detectChanges();

    const resolvedTickets = Array.from(sections[1].querySelectorAll('.gis-detail-item.is-resolved'));
    expect(resolvedTickets).toHaveLength(4);
    for (const item of resolvedTickets) {
      expect(item.querySelector('.grade-emergency')).toBeNull();
      expect(item.querySelector('.grade-watch')).toBeNull();
      const statusText = item.querySelector('.gis-resolved-status')?.textContent?.trim() ?? '';
      expect(statusText.startsWith('✓ ')).toBe(true);
    }
    expect(resolvedTickets[0].querySelector('.gis-resolved-status')?.textContent?.trim()).toBe('✓ Đã đóng');
  });

  it('FR-006 (C1): shows resolved items directly without collapse toggle when n === 0 and m > 0', () => {
    const resolvedOnlyAnomalies = mixedAnomalies.filter((item) =>
      ['Resolved', 'Closed', 'Rejected', 'Dismissed'].includes(item.status),
    );
    const resolvedOnlyTickets = mixedTickets.filter((item) =>
      ['Closed', 'Resolved', 'Completed', 'Cancelled'].includes(item.status),
    );
    const { host } = setupPanel({ anomalies: resolvedOnlyAnomalies, tickets: resolvedOnlyTickets });

    expect(host.querySelectorAll('.gis-resolved-toggle')).toHaveLength(0);
    const sections = Array.from(host.querySelectorAll('.gis-detail-section'));
    expect(sections[0].querySelector('.gis-detail-section-title')?.textContent).toContain('0 đang mở · 4 đã xử lý');
    expect(sections[0].querySelectorAll('.gis-detail-item.is-resolved')).toHaveLength(4);
    expect(sections[1].querySelector('.gis-detail-section-title')?.textContent).toContain('0 đang mở · 4 đã xử lý');
    expect(sections[1].querySelectorAll('.gis-detail-item.is-resolved')).toHaveLength(4);
  });

  it('FR-005 + HC-03 (B2): uses :focus:not(:focus-visible) on .gis-detail-tab and plain green text on .gis-resolved-status', () => {
    const styles = ((GisDetailPanel as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).toMatch(/\.gis-detail-tab[^}]*:focus:not\(:focus-visible\)/);
    expect(styles).toMatch(/\.gis-detail-tab[^}]*:focus-visible/);
    expect(styles).toMatch(
      /\.gis-resolved-status(?:\[_ngcontent-[^\]]+\])?\s*\{[^}]*(?:#15803d|var\(--color-status-success\))/i,
    );
  });

  it('HC-02: renders [role="alert"] with retry button and hides empty-state text when tab2Error is set', () => {
    const { fixture, host } = setupPanel({
      anomalies: [],
      tickets: [],
      tab2Error: 'Không thể tải khiếm khuyết (HTTP 500).',
    });

    const retrySpy = vi.fn();
    fixture.componentInstance.retryTab2.subscribe(retrySpy);

    const alert = host.querySelector('[role="alert"]');
    expect(alert).not.toBeNull();
    expect(alert?.textContent).toContain('HTTP 500');
    expect(host.textContent).not.toContain('Không có khiếm khuyết nào.');

    host.querySelector<HTMLButtonElement>('.gis-detail-retry')?.click();
    expect(retrySpy).toHaveBeenCalledTimes(1);
  });

  it('HC-04: hides detail navigation links for Guest while allowing links for Manager', () => {
    const guest = setupPanel({ role: 'Guest' });
    expect(guest.host.querySelector('a.gis-detail-item')).toBeNull();

    const manager = setupPanel({ role: 'Manager' });
    expect(manager.host.querySelector('a.gis-detail-item')).not.toBeNull();
  });

  it('FR-007 (C2 PA-C2.2): keeps CLOSED_STATUSES untouched and renders grade === none for tower with only Resolved anomaly', () => {
    expect(isOpenAnomalyStatus('Resolved')).toBe(false);
    expect(isOpenAnomalyStatus('Rejected')).toBe(false);
    expect(isOpenAnomalyStatus('Dismissed')).toBe(false);
    expect(isOpenAnomalyStatus('Confirmed')).toBe(true);
    expect(isOpenAnomalyStatus('Closed')).toBe(true);

    const towers: readonly GisTower[] = [
      { id: 't1', towerCode: 'VT-01', regionId: 'w1', latitude: 10.78, longitude: 106.7, transmissionLineId: 'l1' },
    ];
    const anomalies: readonly GisAnomalyFeature[] = [
      {
        id: 'anom-1',
        anomalyId: 'anom-1',
        towerId: 't1',
        towerCode: 'VT-01',
        category: 'Nứt sứ',
        severity: 5,
        latitude: 10.78,
        longitude: 106.7,
        status: 'Resolved',
        targetAssetType: 'Tower',
      },
    ];

    const hierarchy = buildGisHierarchy({
      towers,
      lines: [{ id: 'l1', regionId: 'w1', lineCode: 'DZ-01', name: 'Đường dây 01' }],
      spans: [],
      anomalies,
      regions: [{ id: 'w1', name: 'Phường A', code: 'PA', parentId: null }],
      emergencyCategories: new Set(['nứt sứ']),
      isOpen: (anomaly) => isOpenAnomalyStatus(anomaly.status),
    });

    const features = buildTowerFeatures(towers, hierarchy.towerLevels, null);
    expect(features.features).toHaveLength(1);
    expect(features.features[0].properties?.['grade']).toBe('none');
  });
});
