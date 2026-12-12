import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Observable, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { MaintenanceDetail } from './maintenance-detail';

describe('FE-REQ-224 maintenance-detail FR-004 401/403 error display & retry halt', () => {
  const proofSig1 =
    'https://uav-minio.duckdns.org/uav-media/proof.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=p1';

  function ticketWithProof(fileUrl: string): MaintenanceTicket {
    return {
      id: 't-1',
      ticketCode: 'MT-224-ERR',
      anomalyId: 'a-1',
      managerId: 'manager',
      status: 'InProgress',
      priority: 'High',
      description: 'Kiểm tra hiển thị lỗi quyền/phiên khi tải lại ảnh minh chứng',
      createdAt: '2026-12-12T00:00:00Z',
      anomaly: { id: 'a-1', categoryName: 'Rỉ sét', validationStatus: 'Confirmed', isEmergencyClass: false },
      proofs: [
        {
          id: 'pr-1',
          proofType: 'After',
          fileUrl,
          technicianNotes: '',
          uploadedAt: '2026-12-12T01:00:00Z',
        },
      ],
    };
  }

  function setup(responses: (() => Observable<MaintenanceTicket>)[], role = 'Manager') {
    let idx = 0;
    const api = {
      get: vi.fn(() => responses[Math.min(idx++, responses.length - 1)]()),
    };
    const toast = {
      error: vi.fn(),
      success: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        { provide: MaintenanceApi, useValue: api },
        { provide: Auth, useValue: { user: () => ({ id: 'manager', role }) } },
        { provide: ToastService, useValue: toast },
        {
          provide: NotificationsRealtime,
          useValue: {
            connect: () => undefined,
            joinMaintenance: () => undefined,
            leaveMaintenance: () => undefined,
            joinMission: () => undefined,
            leaveMission: () => undefined,
            disconnect: () => undefined,
            maintenanceEvents$: NEVER,
            notifications$: NEVER,
            status$: NEVER,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 't-1');
    fixture.detectChanges();
    return { fixture, host: fixture.nativeElement as HTMLElement, api, toast };
  }

  it('FR-004 displays session error banner + toast and halts retries when refresh returns 401', async () => {
    const { fixture, host, api, toast } = setup([
      () => of(ticketWithProof(proofSig1)),
      () => throwError(() => new HttpErrorResponse({ status: 401 })),
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const proofImg = host.querySelector<HTMLImageElement>('.md-gallery img')!;
    proofImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.get).toHaveBeenCalledTimes(2);
    const banner = host.querySelector<HTMLElement>('.md-banner-error[role="alert"]');
    expect(banner).toBeTruthy();
    expect((banner?.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(toast.error).toHaveBeenCalledOnce();

    proofImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);
  });

  it('FR-004 displays role-appropriate 403 error banner + toast for Manager without claiming technician reassignment', async () => {
    const { fixture, host, api, toast } = setup([
      () => of(ticketWithProof(proofSig1)),
      () => throwError(() => new HttpErrorResponse({ status: 403 })),
    ], 'Manager');
    await fixture.whenStable();
    fixture.detectChanges();

    const proofImg = host.querySelector<HTMLImageElement>('.md-gallery img')!;
    proofImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.get).toHaveBeenCalledTimes(2);
    const banner = host.querySelector<HTMLElement>('.md-banner-error[role="alert"]');
    expect(banner).toBeTruthy();
    expect((banner?.textContent ?? '').trim().length).toBeGreaterThan(0);
    expect(host.textContent).not.toContain('phân công cho kỹ thuật viên khác');
    expect(toast.error).toHaveBeenCalledOnce();

    proofImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);
  });
});
