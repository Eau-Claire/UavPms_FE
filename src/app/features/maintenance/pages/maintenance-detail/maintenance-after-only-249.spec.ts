import { HttpErrorResponse } from '@angular/common/http';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline } from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, Subject } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceProof, MaintenanceTicket } from '../../../../models/maintenance.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { ProofUpload } from '../../components/proof-upload/proof-upload';
import { MaintenanceApi, maintenanceErrorMessage } from '../../data-access/maintenance-api';
import { MaintenanceDetail } from './maintenance-detail';

const afterProof: MaintenanceProof = {
  id: 'p-after',
  proofType: 'After',
  fileUrl: 'https://img/after-1.jpg',
  technicianNotes: 'Đã thay vật cách điện',
  uploadedAt: '2026-12-14T02:00:00Z',
};

const legacyBeforeProof: MaintenanceProof = {
  id: 'p-before',
  proofType: 'Before',
  fileUrl: 'https://img/before-1.jpg',
  technicianNotes: 'Ảnh cũ trước sửa',
  uploadedAt: '2026-12-10T01:00:00Z',
};

function makeTicket(overrides: Partial<MaintenanceTicket> = {}): MaintenanceTicket {
  return {
    id: 't-249',
    ticketCode: 'TKT-249',
    anomalyId: 'a-249',
    managerId: 'mgr-1',
    technicianId: 'tech-1',
    status: 'InProgress',
    priority: 'High',
    description: 'Vật lạ vướng trên dây dẫn hoặc cột do AI phát hiện (nhãn foreign_object)',
    createdAt: '2026-12-14T00:00:00Z',
    actualStartedAt: '2026-12-14T01:00:00Z',
    tower: { id: 'tw-1', towerCode: 'VT-01' },
    towerId: 'tw-1',
    anomaly: {
      id: 'a-249',
      validationStatus: 'Confirmed',
      missionId: 'ms-1',
      categoryName: 'Vật thể lạ',
      categoryCode: 'FOREIGN_OBJECT',
      isEmergencyClass: false,
      imageUrl: 'https://img/a-249.jpg',
    },
    proofs: [],
    ...overrides,
  };
}

describe('FE-REQ-249 FR-001 & FR-004: Maintenance After-only proof upload and verification', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  function setupDetail(role: string, data: MaintenanceTicket, userId = 'tech-1'): {
    fixture: ComponentFixture<MaintenanceDetail>;
    host: HTMLElement;
    button: (label: string) => HTMLButtonElement | undefined;
  } {
    const maintenanceEvents$ = new Subject<{ ticketId: string; missionId?: string }>();
    const notifications$ = new Subject<{ referenceType?: string; referenceId?: string; title: string; body: string }>();
    const apiMock = {
      get: vi.fn().mockReturnValue(of(data)),
      technicians: vi.fn().mockReturnValue(of([])),
      assign: vi.fn().mockReturnValue(of(data)),
      updateStatus: vi.fn().mockReturnValue(of(data)),
      submitForVerification: vi.fn().mockReturnValue(of(data)),
      rework: vi.fn().mockReturnValue(of(data)),
      close: vi.fn().mockReturnValue(of(data)),
      cancelTicket: vi.fn().mockReturnValue(of(data)),
      uploadProof: vi.fn().mockReturnValue(of(afterProof)),
    };
    const realtimeMock = {
      connect: vi.fn(),
      joinMaintenance: vi.fn(),
      leaveMaintenance: vi.fn(),
      joinMission: vi.fn(),
      leaveMission: vi.fn(),
      maintenanceEvents$: maintenanceEvents$.asObservable(),
      notifications$: notifications$.asObservable(),
      status$: new Subject().asObservable(),
      disconnect: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline]),
        { provide: MaintenanceApi, useValue: apiMock },
        { provide: Auth, useValue: { user: () => ({ id: userId, role }) } },
        { provide: NotificationsRealtime, useValue: realtimeMock },
      ],
    });
    const fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 't-249');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const button = (label: string) =>
      Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes(label));
    return { fixture, host, button };
  }

  it('FR-001 (BUG-1): enables Gửi nghiệm thu when assigned Technician has >= 1 After proof without requiring Before', () => {
    const { button, host } = setupDetail('Technician', makeTicket({ proofs: [afterProof] }));
    const submitBtn = button('Gửi nghiệm thu');
    expect(submitBtn).toBeDefined();
    expect(submitBtn?.disabled).toBe(false);
    expect(host.querySelector('#md-actions-title')).not.toBeNull();
    expect(host.querySelector('app-proof-upload')).not.toBeNull();
  });

  it('FR-001: keeps Gửi nghiệm thu blocked when only legacy Before proof exists and renders Trước sửa badge in gallery', () => {
    const { button, host } = setupDetail('Technician', makeTicket({ proofs: [legacyBeforeProof] }));
    expect(button('Gửi nghiệm thu')).toBeUndefined();
    expect(host.textContent).toContain('Trước sửa');
    const actionsText = host.querySelector('section[aria-labelledby="md-actions-title"]')?.textContent ?? '';
    expect(actionsText).toContain('Cần ít nhất 1 ảnh sau sửa chữa để gửi nghiệm thu.');
    expect(actionsText).not.toContain('Trước sửa');
  });

  it('FR-001 (HC-02): hides Gửi nghiệm thu and proof upload from SystemAdmin even when ticket userId matches', () => {
    const { button, host } = setupDetail(
      'SystemAdmin',
      makeTicket({ technicianId: 'tech-1', proofs: [afterProof] }),
      'tech-1',
    );
    expect(button('Gửi nghiệm thu')).toBeUndefined();
    expect(host.querySelector('app-proof-upload')).toBeNull();
  });

  it('FR-001: ProofUpload hides #proof-type and uploads without proofType form field', () => {
    const api = { uploadProof: vi.fn().mockReturnValue(of(afterProof)) };
    TestBed.configureTestingModule({
      imports: [ProofUpload],
      providers: [{ provide: MaintenanceApi, useValue: api }],
    });
    const fixture = TestBed.createComponent(ProofUpload);
    fixture.componentRef.setInput('ticketId', 't-249');
    fixture.detectChanges();

    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('#proof-type')).toBeNull();
    expect(host.querySelector('#proof-file-hint')?.textContent).toContain('Cần ít nhất 1 ảnh sau sửa chữa');

    const harness = fixture.componentInstance as unknown as { onFilesSelected(e: Event): void };
    const file = new File(['img'], 'repaired.jpg', { type: 'image/jpeg' });
    harness.onFilesSelected({ target: { files: [file], value: 'x' } } as unknown as Event);
    fixture.detectChanges();

    const uploadBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tải lên'),
    );
    uploadBtn?.click();
    fixture.detectChanges();

    expect(api.uploadProof).toHaveBeenCalledTimes(1);
    expect(api.uploadProof.mock.calls[0]).toEqual(['t-249', file, '']);
  });

  it('FR-001: MaintenanceApi.uploadProof omits proofType and maps REPAIR_PROOF_AFTER_REQUIRED cleanly', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(MaintenanceApi);
    const http = TestBed.inject(HttpTestingController);

    api.uploadProof('t-249', new File(['img'], 'done.jpg', { type: 'image/jpeg' }), '  Xong  ').subscribe();
    const req = http.expectOne(`${environment.apiBaseUrl}/maintenance/tickets/t-249/proof`);
    const body = req.request.body as FormData;
    expect(body.has('proofType')).toBe(false);
    expect(body.get('technicianNotes')).toBe('Xong');
    req.flush({ data: afterProof });
    http.verify();

    const msg = maintenanceErrorMessage(
      new HttpErrorResponse({ status: 400, error: { errorCode: 'REPAIR_PROOF_AFTER_REQUIRED' } }),
      'fallback',
    );
    expect(msg).toContain('Cần tải lên ít nhất 1 ảnh sau sửa chữa');
  });

  it('FR-004 (Q-249-1=PA1): keeps Mô tả label and exact BE category description text', () => {
    const { host } = setupDetail('Manager', makeTicket());
    const dts = Array.from(host.querySelectorAll('dt')).map((el) => el.textContent?.trim());
    expect(dts).toContain('Mô tả');
    expect(host.querySelector('.md-description')?.textContent?.trim()).toBe(
      'Vật lạ vướng trên dây dẫn hoặc cột do AI phát hiện (nhãn foreign_object)',
    );
  });
});
