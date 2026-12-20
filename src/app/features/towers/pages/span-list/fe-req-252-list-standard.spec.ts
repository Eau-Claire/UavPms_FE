import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { firstValueFrom, of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ALL_REGIONS, FacilityStore } from '../../../../core/facility/facility-store';
import { ToastService } from '../../../../core/toast/toast.service';
import { MissionsApi } from '../../../missions/data-access/missions-api';
import { MissionList } from '../../../missions/pages/mission-list/mission-list';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { SystemSettingsApi } from '../../../system-settings/data-access/system-settings-api';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { LineDetail } from '../line-detail/line-detail';
import { SpanList } from './span-list';

describe('FE-REQ-252 List Standardization & FE-owned Settings', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-001 orders /missions columns as Mã nhiệm vụ → Tên nhiệm vụ → Khu vực → Độ ưu tiên → Nhân sự / UAV → Trạng thái → Ngày tạo → Thao tác', () => {
    TestBed.configureTestingModule({
      imports: [MissionList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Manager' }), session: signal(null) } },
        {
          provide: NotificationsRealtime,
          useValue: {
            missionEvents$: new Subject(),
            notifications$: new Subject(),
            connect: vi.fn(),
          },
        },
        {
          provide: FacilityStore,
          useValue: {
            facilities: signal([ALL_REGIONS]),
            selected: signal(ALL_REGIONS),
            selectedId: signal(ALL_REGIONS.id),
            select: vi.fn(),
          },
        },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        {
          provide: MissionsApi,
          useValue: {
            list: vi.fn().mockReturnValue(
              of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }),
            ),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(MissionList);
    fixture.detectChanges();
    const headers = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('thead th'),
    ).map((th) => th.textContent?.trim());

    expect(headers).toEqual([
      'Mã nhiệm vụ',
      'Tên nhiệm vụ',
      'Khu vực',
      'Độ ưu tiên',
      'Người quản lý', // Bu 2026-12-20: cột người quản lý thay Nhân sự / UAV.
      'Trạng thái',
      'Ngày tạo',
      'Thao tác',
    ]);
  });

  it('FR-002 puts Mã khoảng cột first on /spans and uses Cột đầu / Cột cuối on /lines/:id Khoảng cột tab', async () => {
    TestBed.configureTestingModule({
      imports: [SpanList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal({ id: 'u1', role: 'Inspector' }) } },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        {
          provide: LinesApi,
          useValue: {
            listAll: () => of([]),
            listSpans: () =>
              of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }),
          },
        },
      ],
    });

    const spanFixture = TestBed.createComponent(SpanList);
    spanFixture.detectChanges();
    const spanHeaders = Array.from(
      (spanFixture.nativeElement as HTMLElement).querySelectorAll('thead th'),
    ).map((th) => th.textContent?.trim());

    expect(spanHeaders).toEqual([
      'Mã khoảng cột',
      'Đường dây',
      'Cột đầu',
      'Cột cuối',
      'Chiều dài (m)',
      'Trạng thái',
      'Thao tác',
    ]);

    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      imports: [LineDetail],
      providers: [
        provideRouter([]),
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        {
          provide: LinesApi,
          useValue: {
            get: () =>
              of({
                line: {
                  id: 'l1',
                  regionId: 'r1',
                  regionName: 'Phường A',
                  lineCode: 'L110-A',
                  name: 'Tuyến A',
                  voltageKv: 110,
                  description: null,
                  isActive: true,
                  towerCount: 2,
                  activeSpanCount: 1,
                  createdAt: null,
                  updatedAt: null,
                },
                towers: [],
                spans: [],
              }),
            listSpans: () =>
              of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }),
          },
        },
      ],
    });

    const lineFixture = TestBed.createComponent(LineDetail);
    lineFixture.componentRef.setInput('id', 'l1');
    lineFixture.detectChanges();
    await lineFixture.whenStable();
    lineFixture.detectChanges();

    const lineHost = lineFixture.nativeElement as HTMLElement;
    lineHost.querySelector<HTMLButtonElement>('#line-tab-spans')?.click();
    lineFixture.detectChanges();

    const lineSpanHeaders = Array.from(
      lineHost.querySelectorAll('#line-panel-spans thead th'),
    ).map((th) => th.textContent?.trim());

    expect(lineSpanHeaders).toEqual([
      'Thứ tự',
      'Mã khoảng cột',
      'Cột đầu',
      'Cột cuối',
      'Chiều dài (m)',
      'Trạng thái',
      'Thao tác',
    ]);
  });

  it('FR-006 prefers FE-owned Vietnamese descriptions for system settings keys that carry BE-REQ-203 in BE seed', async () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });

    const resultPromise = firstValueFrom(TestBed.inject(SystemSettingsApi).getAll());
    const http = TestBed.inject(HttpTestingController);
    http.expectOne((r) => r.url.endsWith('/system-settings')).flush({
      success: true,
      data: [
        {
          key: 'Defect:OtherNormalRiskScore',
          value: '0.6',
          dataType: 'Double',
          description: 'Mức rủi ro mặc định cho mã OTHER mức Normal (BE-REQ-203)',
        },
        {
          key: 'Defect:OtherEmergencyRiskScore',
          value: '1.0',
          dataType: 'Double',
          description: 'Mức rủi ro mặc định cho mã OTHER mức Emergency (BE-REQ-203)',
        },
        {
          key: 'Maintenance:EmergencySlaDays',
          value: '1',
          dataType: 'Int',
          description: 'Số ngày SLA mặc định cho phiếu bảo trì khẩn cấp (BE-REQ-203)',
        },
        {
          key: 'Maintenance:StandardSlaDays',
          value: '7',
          dataType: 'Int',
          description: 'Số ngày SLA mặc định cho phiếu bảo trì thường (BE-REQ-203)',
        },
      ],
    });

    const items = await resultPromise;
    expect(items).toHaveLength(4);
    for (const item of items) {
      expect(item.description).not.toContain('BE-REQ-');
      expect(item.description.length).toBeGreaterThan(10);
    }
    http.verify();
  });
});
