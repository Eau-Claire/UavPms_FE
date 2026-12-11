import '@angular/compiler';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { beforeEach, afterEach, describe, expect, it } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { AuditLogViewer } from './audit-log-viewer';

const SLA_KEY = 'Maintenance:EmergencySlaDays';
const SETTING_ID = 'a09bf925-c121-4232-bc18-8d3c69dda801';
const LOOKUP = `${environment.apiBaseUrl}/system-settings/${encodeURIComponent(SLA_KEY)}`;
const AUDIT = `${environment.apiBaseUrl}/audit-logs`;
const FALLBACK = 'Cấu hình hệ thống: Cập nhật';

const change = (id: string, oldValues: string | null, newValues: string | null) => ({
  id, userId: 'admin-id', operatorEmail: 'admin@example.test', tableName: 'SystemSettings',
  recordId: SETTING_ID, actionType: 'Modified', oldValues, newValues, createdAt: '2026-12-11T12:54:48Z',
});

describe('FE #86 emergency maintenance SLA audit', () => {
  let fixture: ComponentFixture<AuditLogViewer>;
  let http: HttpTestingController;
  let root: HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [AuditLogViewer],
      providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AuditLogViewer);
    root = fixture.nativeElement as HTMLElement;
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  function emitPage(...items: object[]): void {
    http.expectOne((request) => request.url === AUDIT).flush({
      success: true, data: { items, pagination: { page: 1, pageSize: 10, totalCount: items.length } },
    });
    fixture.detectChanges();
  }

  function emitLookup(): void {
    const lookup = http.expectOne(LOOKUP);
    expect(lookup.request.method).toBe('GET');
    lookup.flush({ success: true, data: { id: SETTING_ID, key: SLA_KEY, value: '999' } });
    fixture.detectChanges();
  }

  it('shows historical values in both directions, including the detail and actor', () => {
    emitPage(change('1', '{"Value":"1","Ignored":"do not render"}', '{"value":"3"}'),
      change('2', '{"Value":3}', '{"Value":"1"}'));
    expect(root.querySelector('tbody')?.textContent).toContain(FALLBACK);
    emitLookup();
    expect(root.querySelector('tbody')?.textContent).toContain('SLA phiếu bảo trì khẩn cấp: 1 ngày → 3 ngày');
    expect(root.querySelector('tbody')?.textContent).toContain('SLA phiếu bảo trì khẩn cấp: 3 ngày → 1 ngày');
    expect(root.textContent).not.toContain('999');
    expect(root.textContent).not.toContain('do not render');
    root.querySelector<HTMLButtonElement>('tbody button')?.click();
    fixture.detectChanges();
    const modal = root.querySelector('[role="dialog"]');
    expect(modal?.textContent).toContain('SLA phiếu bảo trì khẩn cấp: 1 ngày → 3 ngày');
    expect(modal?.textContent).toContain('admin@example.test');
    expect(modal?.textContent).not.toContain('do not render');
  });

  it('uses a dash only for an invalid side, and the generic label if both sides are invalid', () => {
    emitPage(change('1', '{invalid', '{"Value":3}'), change('2', '{"Value":"3"}', '{"Value":"1.5"}'),
      change('3', '{"Value":{"raw":"ignored"}}', '{"Value":"9007199254740993"}'));
    emitLookup();
    const rows = root.querySelectorAll('tbody tr');
    expect(rows[0]?.textContent).toContain('— → 3 ngày');
    expect(rows[1]?.textContent).toContain('3 ngày → —');
    expect(rows[2]?.textContent).toContain(FALLBACK);
    expect(root.textContent).not.toContain('ignored');
    expect(root.textContent).not.toContain('9007199254740993');
  });

  it('does not label changes to another setting or to a non-Modified action', () => {
    emitPage(change('1', '{"Value":"1"}', '{"Value":"3"}'),
      { ...change('2', '{"Value":"1"}', '{"Value":"3"}'), recordId: 'unknown-setting' },
      { ...change('3', null, '{"Value":"2"}'), actionType: 'Added' });
    emitLookup();
    const rows = root.querySelectorAll('tbody tr');
    expect(rows[1]?.textContent).toContain(FALLBACK);
    expect(rows[2]?.textContent).not.toContain('SLA phiếu bảo trì khẩn cấp');
  });

  it('only starts the lookup when needed and does not repeat it on page refresh', () => {
    const record = change('1', '{"Value":1}', '{"Value":3}');
    emitPage({ ...record, tableName: 'Missions' }, { ...record, id: '2', actionType: 'Added' });
    http.expectNone(LOOKUP);
    const refresh = root.querySelector<HTMLButtonElement>('[aria-label="Tải lại nhật ký"]');
    refresh?.click();
    emitPage(record);
    const pending = http.expectOne(LOOKUP);
    refresh?.click();
    emitPage(record);
    http.expectNone(LOOKUP);
    pending.flush({ success: true, data: { id: SETTING_ID, key: SLA_KEY } });
    fixture.detectChanges();
    refresh?.click();
    emitPage(record);
    http.expectNone(LOOKUP);
    expect(root.textContent).toContain('1 ngày → 3 ngày');
  });

  it('keeps the audit table available when lookup fails', () => {
    const record = change('1', '{"Value":1}', '{"Value":3}');
    emitPage(record);
    http.expectOne(LOOKUP).flush(null, { status: 503, statusText: 'Unavailable' });
    fixture.detectChanges();
    expect(root.querySelector('tbody')?.textContent).toContain(FALLBACK);
    expect(root.querySelector('tbody')?.textContent).toContain('admin@example.test');
    expect(root.textContent).not.toContain('Không thể tải nhật ký hệ thống');
  });
});
