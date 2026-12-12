import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { MaintenanceDetail } from './maintenance-detail';

describe('FE-REQ-224 maintenance-detail signed proof refresh', () => {
  const proofSig1 =
    'https://uav-minio.duckdns.org/uav-media/proof.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=p1';
  const proofSig2 =
    'https://uav-minio.duckdns.org/uav-media/proof.jpg?X-Amz-Algorithm=AWS4-HMAC-SHA256&X-Amz-Expires=600&X-Amz-Signature=p2';

  function ticketWithProof(fileUrl: string): MaintenanceTicket {
    return {
      id: 't-1',
      ticketCode: 'MT-224',
      anomalyId: 'a-1',
      managerId: 'manager',
      status: 'InProgress',
      priority: 'High',
      description: 'Kiểm tra minh chứng bảo trì',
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

  function setup(responses: Array<() => ReturnType<MaintenanceApi['get']>>) {
    let idx = 0;
    const api = {
      get: vi.fn(() => responses[Math.min(idx++, responses.length - 1)]()),
    };

    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        { provide: MaintenanceApi, useValue: api },
        { provide: Auth, useValue: { user: () => ({ id: 'manager', role: 'Manager' }) } },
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
    const host = fixture.nativeElement as HTMLElement;
    return { fixture, host, api };
  }

  it('FR-002 refreshes expired signed proof URL once via GET /maintenance/tickets/{id} and caps same-URL retry', async () => {
    const { fixture, host, api } = setup([
      () => of(ticketWithProof(proofSig1)),
      () => of(ticketWithProof(proofSig2)),
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const proofImg = () => host.querySelector<HTMLImageElement>('.md-gallery img')!;
    expect(proofImg().getAttribute('src')).toBe(proofSig1);

    proofImg().dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(api.get).toHaveBeenCalledTimes(2);
    expect(proofImg().getAttribute('src')).toBe(proofSig2);

    // Once same URL fails twice, no infinite loop
    proofImg().dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(3);

    proofImg().dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(3);
  });

  it('FR-004 stops retrying permanently when proof refresh GET returns 403', async () => {
    const { fixture, host, api } = setup([
      () => of(ticketWithProof(proofSig1)),
      () => throwError(() => new HttpErrorResponse({ status: 403 })),
    ]);
    await fixture.whenStable();
    fixture.detectChanges();

    const proofImg = host.querySelector<HTMLImageElement>('.md-gallery img')!;
    proofImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);

    proofImg.dispatchEvent(new Event('error'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(api.get).toHaveBeenCalledTimes(2);
  });
});
