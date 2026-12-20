import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline } from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, Subject } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceProof, MaintenanceTicket } from '../../../../models/maintenance.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { MaintenanceDetail } from './maintenance-detail';

const proof = (id: string, proofType: 'Before' | 'After'): MaintenanceProof => ({
  id, proofType, fileUrl: `https://img/${id}.jpg`, technicianNotes: 'Ảnh minh chứng', uploadedAt: '2026-12-07T01:00:00Z',
});

// Mốc bắt đầu có phần lẻ micro giây như DB trả về; 08:00:23 giờ Việt Nam.
const ticket: MaintenanceTicket = {
  id: 't1', ticketCode: 'TKT-1', anomalyId: 'a1', managerId: 'm1', status: 'InProgress', priority: 'High',
  description: 'Đứt sợi dây dẫn', createdAt: '2026-12-07T00:00:00Z', technicianId: 'u1',
  actualStartedAt: '2026-12-07T01:00:23.456789Z', proofs: [proof('p0', 'Before'), proof('p1', 'After')],
};

describe('MaintenanceDetail completion time picker', () => {
  let fixture: ComponentFixture<MaintenanceDetail>;
  const submitForVerification = vi.fn(() => of({ ...ticket, status: 'PendingVerification' }));

  const setField = (selector: string, value: string, eventName: 'input' | 'change' = 'input') => {
    const field = (fixture.nativeElement as HTMLElement).querySelector(selector) as HTMLInputElement;
    field.value = value;
    field.dispatchEvent(new Event(eventName));
    fixture.detectChanges();
  };

  const openDialog = async () => {
    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline]),
        { provide: MaintenanceApi, useValue: { get: vi.fn(() => of(ticket)), technicians: vi.fn(() => of([])), submitForVerification } },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'Technician' }) } },
        { provide: NotificationsRealtime, useValue: {
          connect: vi.fn(), joinMaintenance: vi.fn(), leaveMaintenance: vi.fn(), joinMission: vi.fn(), leaveMission: vi.fn(),
          maintenanceEvents$: new Subject(), notifications$: new Subject(), status$: new Subject(), disconnect: vi.fn(),
        } },
      ],
    });
    fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 't1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Gửi nghiệm thu'))!.click();
    fixture.detectChanges();
    return host.querySelector('#submit-verification-dialog') as HTMLElement;
  };

  it('picking the start minute sends the start time rounded up to the next second, and the field has no fixed max', async () => {
    const dialog = await openDialog();
    const field = dialog.querySelector('#submit-actual-completed-at') as HTMLInputElement;
    expect(field.max).toBe('');

    setField('#submit-root-cause', 'Dây đứt do gió giật mạnh.');
    setField('#submit-corrective-action', 'Đã nối lại dây dẫn.');
    setField('#submit-execution-method', 'Hotline', 'change');
    setField('#submit-actual-completed-at', '2026-12-07T08:00');
    Array.from(dialog.querySelectorAll('button')).find((b) => b.textContent?.includes('Xác nhận gửi nghiệm thu'))!.click();
    fixture.detectChanges();

    expect(submitForVerification).toHaveBeenCalledWith('t1', expect.objectContaining({
      actualCompletedAt: '2026-12-07T01:00:24.000Z',
    }));
  });
});
