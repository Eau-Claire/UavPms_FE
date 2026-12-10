import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, NEVER } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { MaintenanceDetail } from './maintenance-detail';

describe('Maintenance detail B7 polish', () => {
  it.each(['Kiểm tra cột', '  SỨ VỠ  '])('keeps tabs usable and hides redundant fields for %s', async (description) => {
    const data: MaintenanceTicket = {
      id: 't-b7', ticketCode: 'TKT-1', anomalyId: 'a-1', managerId: 'manager',
      status: 'Closed', priority: 'Emergency', createdAt: '2026-12-07T00:00:00Z',
      resolvedAt: '2026-12-08T00:00:00Z', rootCause: 'Sứ nứt', description,
      anomaly: { id: 'a-1', categoryName: 'Sứ vỡ', validationStatus: 'Confirmed', isEmergencyClass: true },
      towerId: 'pole-1', tower: { id: 'pole-1', towerCode: 'T-01', towerType: 'Thép đơn thân' },
      proofs: [],
    };
    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        { provide: MaintenanceApi, useValue: { get: () => of(data) } },
        { provide: Auth, useValue: { user: () => ({ id: 'manager', role: 'Manager' }) } },
        { provide: NotificationsRealtime, useValue: {
          connect: () => undefined, joinMaintenance: () => undefined, leaveMaintenance: () => undefined,
          joinMission: () => undefined, leaveMission: () => undefined, disconnect: () => undefined,
          maintenanceEvents$: NEVER, notifications$: NEVER, status$: NEVER,
        } },
      ],
    });
    const fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', data.id);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const fields = [...page.querySelectorAll('.md-ticket-meta dt')].map(field => field.textContent?.trim());
    const metadata = ['Cột điện', 'Nhiệm vụ bay', 'Kỹ thuật viên', 'Quản lý phụ trách', 'Hạn xử lý'];
    expect(fields).toEqual(description === 'Kiểm tra cột' ? [...metadata, 'Mô tả'] : metadata);
    expect(page.querySelector('#md-actions-title')).toBeNull();
    expect(page.querySelector('.md-ticket-meta')?.textContent).not.toContain('Thép đơn thân');
    expect(page.querySelector('#md-evidence-panel')?.textContent).not.toContain('Nghiêm trọng');
    const evidence = page.querySelector<HTMLElement>('#md-evidence-panel')!;
    const report = page.querySelector<HTMLElement>('#md-report-panel')!;
    expect(evidence.hidden).toBe(false);
    expect(report.hidden).toBe(true);
    page.querySelector<HTMLButtonElement>('#md-report-tab')!.click();
    fixture.detectChanges();
    expect(evidence.hidden).toBe(true);
    expect(report.hidden).toBe(false);
    expect(report.textContent).toContain('Sứ nứt');
  });
});
