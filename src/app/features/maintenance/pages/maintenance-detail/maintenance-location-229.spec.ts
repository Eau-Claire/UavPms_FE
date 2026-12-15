import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline } from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi, normalizeTicket } from '../../data-access/maintenance-api';
import { MaintenanceDetail } from './maintenance-detail';

describe('FE-REQ-229 maintenance ticket asset label', () => {
  it.each([
    { raw: { spanId: 's1', span: { id: 's1', spanCode: 'T01–T02' } }, label: 'Khoảng cột', value: 'T01–T02' },
    { raw: { towerId: 't1', tower: { id: 't1', towerCode: 'T-01' } }, label: 'Cột điện', value: 'T-01' },
    { raw: {}, label: 'Vị trí', value: 'Chưa có thông tin' },
  ])('labels the location from the API as $label', async ({ raw, label, value }) => {
    const ticket = normalizeTicket({
      id: 'p1', ticketCode: 'TKT-1', anomalyId: 'a1', managerId: 'u1',
      status: 'Open', priority: 'Normal', description: 'Vật lạ vướng dây', ...raw,
    });
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      provideNzIcons([ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline]),
      { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'SystemAdmin' }) } },
      { provide: MaintenanceApi, useValue: { get: () => of(ticket), technicians: () => of([]) } },
      { provide: NotificationsRealtime, useValue: {
        connect: vi.fn(), joinMaintenance: vi.fn(), leaveMaintenance: vi.fn(),
        joinMission: vi.fn(), leaveMission: vi.fn(),
        maintenanceEvents$: new Subject(), notifications$: new Subject(), status$: new Subject(),
      } },
    ] });
    const fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const location = host.querySelector('.md-ticket-meta > div:first-child');
    expect(location?.querySelector('dt')?.textContent?.trim()).toBe(label);
    expect(location?.querySelector('dd')?.textContent).toContain(value);
  });
});
