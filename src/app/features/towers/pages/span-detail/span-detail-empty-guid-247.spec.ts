import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { SpanHistory } from '../../../../models/lines.models';
import { RegionsApi } from '../../data-access/regions-api';
import { SpansHistoryApi } from '../../data-access/spans-history-api';
import { SpanDetail } from './span-detail';

const ZERO_GUID = '00000000-0000-0000-0000-000000000000';

const emptyRegionSpanHistory: SpanHistory = {
  span: {
    id: 's-empty-region',
    transmissionLineId: 'l1',
    transmissionLineCode: 'L110-A',
    regionId: ZERO_GUID,
    fromTowerId: 't1',
    fromTowerCode: 'VT01',
    toTowerId: 't2',
    toTowerCode: 'VT02',
    spanCode: 'L110-A:VT01-VT02',
    sequenceOrder: 1,
    geometry: null,
    lengthMeters: 200,
    isActive: true,
    createdAt: '2026-12-01T00:00:00Z',
  },
  anomalies: [],
  maintenanceHistory: [],
  stats: {
    totalAnomalies: 0,
    openAnomalies: 0,
    pendingAnomalies: 0,
    confirmedAnomalies: 0,
    totalTickets: 0,
    openTickets: 0,
    inProgressTickets: 0,
    activeTickets: 0,
  },
  anomaliesPagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
  maintenancePagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 },
};

describe('FE-REQ-247 FR-006 (B-39) SpanDetail empty GUID regionId', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('treats 00000000-0000-0000-0000-000000000000 as missing regionId, renders — and skips RegionsApi.get', () => {
    const regionGetSpy = vi.fn(() => of({ id: ZERO_GUID, code: 'R', name: 'Unexpected', type: 'Ward', isActive: true }));
    TestBed.configureTestingModule({
      imports: [SpanDetail],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }) } },
        { provide: SpansHistoryApi, useValue: { history: vi.fn(() => of(emptyRegionSpanHistory)) } },
        { provide: RegionsApi, useValue: { get: regionGetSpy } },
      ],
    });

    const fixture = TestBed.createComponent(SpanDetail);
    fixture.componentRef.setInput('id', 's-empty-region');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    const metaItems = Array.from(host.querySelectorAll('.line-meta-grid .meta-item'));
    const regionItem = metaItems.find((item) => item.querySelector('.meta-label')?.textContent?.trim() === 'Khu vực');
    expect(regionItem).toBeDefined();
    expect(regionItem?.querySelector('.meta-val')?.textContent?.trim()).toBe('—');
    expect(regionItem?.querySelector('a')).toBeNull();
    expect(host.textContent).not.toContain('Không tải được khu vực');
    expect(regionGetSpy).not.toHaveBeenCalled();
  });
});
