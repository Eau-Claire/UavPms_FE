import '@angular/compiler';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { AuditRecord } from '../../../../models/audit.models';
import { AuditApi } from '../../data-access/audit-api';
import { AuditLogViewer } from './audit-log-viewer';

const projectLog: AuditRecord = {
  id: 'business', recordId: 'project-1', userId: 'user-1', operatorEmail: 'admin@example.test',
  tableName: 'InspectionProjects', actionType: 'PROJECT_CANCELLED',
  createdAt: '2026-12-10T00:00:02Z', oldValues: '{}',
  newValues: '{"EarlyCloseReason":"Điều chỉnh kế hoạch"}', ipAddress: '', userAgent: '',
};
const projectEf: AuditRecord = {
  ...projectLog, id: 'ef', actionType: 'Modified', createdAt: '2026-12-10T00:00:00Z',
  oldValues: '{"Code":"DKT-123","Status":"Active"}',
  newValues: '{"code":"DKT-123","status":"Cancelled","earlyCloseReason":"Không thay lý do nghiệp vụ"}',
};

function render(items: readonly AuditRecord[]) {
  TestBed.configureTestingModule({
    imports: [AuditLogViewer],
    providers: [
      provideRouter([]),
      {
        provide: AuditApi,
        useValue: { list: () => of({ items, pagination: { page: 1, pageSize: 10, totalItems: 20, totalPages: 2 } }) },
      },
    ],
  });
  const fixture = TestBed.createComponent(AuditLogViewer);
  fixture.detectChanges();
  return { fixture, el: fixture.nativeElement as HTMLElement };
}

describe('FE-REQ-208 audit log presentation', () => {
  it('FR-006 translates known codes and never renders unknown action or entity identifiers', () => {
    const { el } = render([
      projectLog,
      { ...projectLog, id: 'unknown', tableName: 'InternalTableExample', actionType: 'UNKNOWN_ACTION_EXAMPLE' },
    ]);
    const table = el.querySelector('table')?.textContent;
    expect(table).toContain('Hủy đợt kiểm tra');
    expect(table).toContain('Thao tác khác');
    expect(table).toContain('Đối tượng khác');
    expect(table).not.toContain('PROJECT_CANCELLED');
    expect(table).not.toContain('InternalTableExample');
    expect(table).not.toContain('UNKNOWN_ACTION_EXAMPLE');
  });

  it('FR-007 displays a real identifier, translated state change and approved business reason', () => {
    const { el } = render([projectLog, projectEf]);
    const table = el.querySelector('table')?.textContent;
    expect(table).toContain('Chi tiết thay đổi');
    expect(table).toContain('DKT-123');
    expect(table).toContain('Đang triển khai → Đã hủy');
    expect(table).toContain('Điều chỉnh kế hoạch');
    expect(table).not.toContain('Không thay lý do nghiệp vụ');
    expect(table).toContain('10/12/2026 07:00');
  });

  it('FR-007 omits malformed JSON and sensitive payload values in the detail dialog', () => {
    const { el, fixture } = render([{
      ...projectLog,
      oldValues: 'Error: technical stack trace',
      newValues: '{"Password":"fixture-secret","Status":"UnknownStateExample","EarlyCloseReason":"Liên hệ user@example.test"}',
    }]);
    el.querySelector<HTMLButtonElement>('tbody button[aria-label="Xem chi tiết thay đổi của bản ghi"]')?.click();
    fixture.detectChanges();
    const dialog = el.querySelector('[role="dialog"]')?.textContent;
    expect(dialog).toContain('Chi tiết nhật ký hệ thống');
    expect(dialog).not.toContain('stack trace');
    expect(dialog).not.toContain('fixture-secret');
    expect(dialog).not.toContain('UnknownStateExample');
    expect(dialog).not.toContain('user@example.test');
    expect(dialog).not.toContain('Xem dữ liệu JSON kỹ thuật');
  });

  it('FR-008 merges an EF change at the 2s boundary and keeps otherwise unrelated rows', () => {
    const { el } = render([
      projectLog,
      projectEf,
      { ...projectEf, id: 'other-actor', userId: 'user-2' },
      { ...projectEf, id: 'older', createdAt: '2026-12-09T23:59:59.999Z' },
      { ...projectEf, id: 'other-record', recordId: 'project-2' },
      { ...projectLog, id: 'other-event', actionType: 'PROJECT_COMPLETED', createdAt: '2026-12-10T00:00:03Z' },
    ]);
    expect(el.querySelectorAll('tbody tr')).toHaveLength(5);
  });
});
