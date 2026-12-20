import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { RealtimeRefreshService, RealtimeRefreshTopic } from '../../../../core/services/realtime-refresh.service';
import { AuditApi } from '../../../audit/data-access/audit-api';
import { AuditLogViewer } from '../../../audit/pages/audit-log-viewer/audit-log-viewer';
import { SystemSettingsApi, validateSystemSettingValue } from '../../../system-settings/data-access/system-settings-api';
import { OperationsDashboard } from './operations-dashboard';

describe('FE-REQ-247 FR-003 + FR-005 Dashboard without audit tab and no MF01/MF02 in UI', () => {
  afterEach(() => {
    vi.useRealTimers();
    TestBed.resetTestingModule();
  });

  it('FR-003 + FR-005: omits audit tab and /audit-logs requests across load, region switch, refresh, tab switch and realtime; hides MF01/MF02', () => {
    vi.useFakeTimers();
    const events$ = new Subject<RealtimeRefreshTopic>();
    TestBed.configureTestingModule({
      imports: [OperationsDashboard],
      providers: [
        provideRouter([]),
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: Auth, useValue: { user: signal({ id: 'admin-1', role: 'SystemAdmin' }) } },
        { provide: RealtimeRefreshService, useValue: { events$: events$.asObservable() } },
      ],
    });

    const fixture = TestBed.createComponent(OperationsDashboard);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    const host = fixture.nativeElement as HTMLElement;

    const flushAllSources = () => {
      for (const req of http.match((r) => r.url.startsWith(environment.apiBaseUrl))) {
        if (req.request.url.endsWith('/regions')) {
          req.flush({ success: true, data: { items: [{ id: 'w1', name: 'Phường A', type: 'Ward', isActive: true }], pagination: { page: 1, pageSize: 100, totalItems: 1, totalPages: 1 } } });
        } else if (req.request.url.endsWith('/projects')) {
          req.flush({ success: true, data: { items: [], totalCount: 0, totalPages: 0 } });
        } else if (req.request.url.endsWith('/pre-mission-assessments')) {
          req.flush({ success: true, data: { items: [{ id: 'ast-1', assessmentCode: 'PA-01', regionId: 'w1', status: 'Ready', validUntil: '2099-01-01T00:00:00Z', plannedStart: '2099-01-01T01:00:00Z' }], totalCount: 1, totalPages: 1 } });
        } else {
          req.flush({ success: true, data: { items: [], totalCount: 0, totalPages: 0 } });
        }
      }
      fixture.detectChanges();
    };

    flushAllSources();

    const tabs = Array.from(host.querySelectorAll<HTMLButtonElement>('[role="tab"]'));
    // Bu 2026-12-20: thêm tab Nhiệm vụ đang thực hiện cho Manager/Admin.
    expect(tabs).toHaveLength(4);
    expect(tabs.map((tab) => tab.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      expect.stringContaining('Hồ sơ sẵn sàng lập nhiệm vụ'),
      expect.stringContaining('Khiếm khuyết khẩn và nghiệm thu'),
      expect.stringContaining('Nhiệm vụ cần điều phối'),
      expect.stringContaining('Nhiệm vụ đang thực hiện'),
    ]);
    expect(host.querySelectorAll('[data-unified-kpi]')).toHaveLength(4);
    expect(host.querySelector('[data-unified-kpi="readiness"]')?.textContent).toContain('Hồ sơ sẵn sàng lập nhiệm vụ');
    expect(host.querySelector('[data-dashboard-view="audit"]')).toBeNull();
    expect(host.textContent).not.toContain('Nhật ký quản trị');
    expect(host.textContent).not.toMatch(/MF-?0[12]/i);

    for (const tab of tabs) {
      tab.click();
      fixture.detectChanges();
    }

    host.querySelector<HTMLButtonElement>('button.refresh')?.click();
    fixture.detectChanges();
    flushAllSources();

    const regionSelect = host.querySelector<HTMLSelectElement>('[data-dashboard-region]');
    if (regionSelect) {
      regionSelect.value = 'w1';
      regionSelect.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      flushAllSources();
    }

    events$.next('mission');
    vi.advanceTimersByTime(350);
    fixture.detectChanges();
    flushAllSources();

    http.expectNone((req) => req.url.includes('/audit-logs'));
    http.verify();
  });

  it('FR-003: keeps standalone AuditLogViewer (/system/audit-logs) working with pageSize=20', () => {
    const listSpy = vi.fn(() => of({ items: [], pagination: { page: 1, pageSize: 20, totalItems: 0, totalPages: 1 } }));
    TestBed.configureTestingModule({
      imports: [AuditLogViewer],
      providers: [
        provideRouter([]),
        { provide: AuditApi, useValue: { list: listSpy } },
      ],
    });
    const fixture = TestBed.createComponent(AuditLogViewer);
    fixture.detectChanges();
    expect(listSpy).toHaveBeenCalledWith(expect.objectContaining({ page: 1, pageSize: 20 }));
  });

  it('FR-005: replaces MF01/MF02 in SystemSettingsApi descriptions and validation error messages', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(SystemSettingsApi);
    const http = TestBed.inject(HttpTestingController);

    let items: readonly { key: string; description: string }[] = [];
    api.getAll().subscribe((res) => (items = res));
    http.expectOne((r) => r.url.endsWith('/system-settings')).flush({
      success: true,
      data: [
        { key: 'Assessment:ValidityHours', value: '24', dataType: 'Int' },
        { key: 'Assessment:ReserveBatteryPercent', value: '20', dataType: 'Double' },
      ],
    });
    http.verify();

    expect(items).toHaveLength(2);
    for (const item of items) {
      expect(item.description).not.toMatch(/MF-?0[12]/i);
    }

    const hoursErr = validateSystemSettingValue({ key: 'Assessment:ValidityHours', dataType: 'Int' }, '0') ?? '';
    const batteryErr = validateSystemSettingValue({ key: 'Assessment:ReserveBatteryPercent', dataType: 'Double' }, '0') ?? '';
    expect(hoursErr).toBeTruthy();
    expect(hoursErr).not.toMatch(/MF-?0[12]/i);
    expect(batteryErr).toBeTruthy();
    expect(batteryErr).not.toMatch(/MF-?0[12]/i);
  });
});
