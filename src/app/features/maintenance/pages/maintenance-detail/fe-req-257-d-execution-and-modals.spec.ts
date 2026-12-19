import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  ArrowLeftOutline,
  CheckCircleOutline,
  SafetyCertificateOutline,
  ToolOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, Subject } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { MaintenanceProof, MaintenanceTicket } from '../../../../models/maintenance.models';
import { UserRecord } from '../../../../models/users.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { UsersApi } from '../../../users/data-access/users-api';
import { UserManagement } from '../../../users/pages/user-management/user-management';
import { MaintenanceApi, maintenanceErrorMessage } from '../../data-access/maintenance-api';
import { maintenanceExecutionMethodLabel } from '../../data-access/maintenance-labels';
import { MaintenanceDetail } from './maintenance-detail';

const afterProof: MaintenanceProof = {
  id: 'p1',
  proofType: 'After',
  fileUrl: 'https://img/after.jpg',
  technicianNotes: 'Sau sửa xong',
  uploadedAt: '2026-12-07T03:00:00Z',
};

const ticket = (overrides: Partial<MaintenanceTicket> = {}): MaintenanceTicket => ({
  id: 't1',
  ticketCode: 'TKT-1',
  anomalyId: 'a1',
  managerId: 'm1',
  technicianId: 'tech1',
  status: 'InProgress',
  priority: 'High',
  description: 'Nứt sứ cách điện',
  createdAt: '2026-12-07T00:00:00Z',
  tower: { id: 'tw1', towerCode: 'T-01' },
  towerId: 'tw1',
  anomaly: {
    id: 'a1',
    validationStatus: 'Confirmed',
    missionId: 'ms1',
    categoryName: 'Nứt sứ',
    isEmergencyClass: false,
    imageUrl: 'https://img/a1.jpg',
  },
  proofs: [afterProof],
  ...overrides,
});

const adminUser: AuthUser = {
  id: 'admin-1',
  email: 'admin@evn.vn',
  fullName: 'Quản trị viên',
  role: 'SystemAdmin',
  mustChangePassword: false,
};

const sampleUsers: readonly UserRecord[] = [
  {
    id: 'u-1',
    username: 'inspector1',
    fullName: 'Nguyễn Văn An',
    email: 'an.nv@evn.vn',
    phone: '0912345678',
    role: 'Inspector',
    status: 'Active',
    createdAt: '2026-11-29T00:00:00Z',
  },
];

describe('FE-REQ-257 Worker D (FR-004 execution method labels & FR-005 modal footers)', () => {
  it('FR-004: maintenanceExecutionMethodLabel uses explicit Vietnamese labels', () => {
    expect(maintenanceExecutionMethodLabel('PowerCut')).toBe('Cắt điện để thi công');
    expect(maintenanceExecutionMethodLabel('Hotline')).toBe('Thi công hotline (không cắt điện)');
    expect(maintenanceExecutionMethodLabel('')).toBe('—');
    expect(maintenanceExecutionMethodLabel(null)).toBe('—');
  });

  it('FR-004: maintenanceErrorMessage for INVALID_EXECUTION_METHOD uses new labels', () => {
    const err = new HttpErrorResponse({
      status: 400,
      error: { errorCode: 'INVALID_EXECUTION_METHOD' },
    });
    const message = maintenanceErrorMessage(err, 'fallback');
    expect(message).toContain('Cắt điện để thi công');
    expect(message).toContain('Thi công hotline (không cắt điện)');
  });

  describe('MaintenanceDetail submit verification dialog (FR-004 & FR-005)', () => {
    let fixture: ComponentFixture<MaintenanceDetail>;

    const setupMaintenance = async () => {
      const api = {
        get: vi.fn().mockReturnValue(of(ticket())),
        technicians: vi.fn().mockReturnValue(of([])),
        assign: vi.fn(),
        updateStatus: vi.fn(),
        submitForVerification: vi.fn(),
        rework: vi.fn(),
        close: vi.fn(),
        cancelTicket: vi.fn(),
        uploadProof: vi.fn(),
      };
      const realtime = {
        connect: vi.fn(),
        joinMaintenance: vi.fn(),
        leaveMaintenance: vi.fn(),
        joinMission: vi.fn(),
        leaveMission: vi.fn(),
        maintenanceEvents$: new Subject().asObservable(),
        notifications$: new Subject().asObservable(),
        status$: new Subject().asObservable(),
        disconnect: vi.fn(),
      };

      TestBed.configureTestingModule({
        imports: [MaintenanceDetail],
        providers: [
          provideRouter([]),
          provideNzIcons([ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline]),
          { provide: MaintenanceApi, useValue: api },
          { provide: Auth, useValue: { user: () => ({ id: 'tech1', role: 'Technician' }) } },
          { provide: NotificationsRealtime, useValue: realtime },
        ],
      });
      fixture = TestBed.createComponent(MaintenanceDetail);
      fixture.componentRef.setInput('id', 't1');
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    const openSubmitDialog = (): HTMLElement => {
      const btn = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
        (b) => b.textContent?.includes('Gửi nghiệm thu'),
      );
      expect(btn).toBeTruthy();
      btn!.click();
      fixture.detectChanges();
      const dialog = fixture.nativeElement.querySelector('#submit-verification-dialog') as HTMLElement | null;
      expect(dialog).not.toBeNull();
      return dialog!;
    };

    it('FR-004: select has clear option labels, placeholder, unchanged BE values, and hint', async () => {
      await setupMaintenance();
      const dialog = openSubmitDialog();

      const select = dialog.querySelector('#submit-execution-method') as HTMLSelectElement | null;
      expect(select).not.toBeNull();

      const options = Array.from(select!.querySelectorAll('option')).map((o) => ({
        value: o.value,
        text: o.textContent?.trim(),
      }));
      expect(options).toEqual([
        { value: '', text: 'Chọn hình thức thi công' },
        { value: 'PowerCut', text: 'Cắt điện để thi công' },
        { value: 'Hotline', text: 'Thi công hotline (không cắt điện)' },
      ]);
      expect(dialog.textContent).toContain('Ghi chi tiết cách làm ở mục Biện pháp khắc phục.');
    });

    it('FR-005: submit verification modal has no header corner close button and footer has Đóng left of primary', async () => {
      await setupMaintenance();
      const dialog = openSubmitDialog();

      const headerCloseButtons = dialog.querySelectorAll('header button');
      expect(headerCloseButtons.length).toBe(0);

      const footerButtons = Array.from(dialog.querySelectorAll('footer button')).map((b) =>
        b.textContent?.trim(),
      );
      expect(footerButtons[0]).toBe('Đóng');
      expect(footerButtons[1]).toContain('Xác nhận gửi nghiệm thu');
    });
  });

  describe('UserManagement create user modal (FR-005)', () => {
    it('FR-005: Thêm người dùng modal has no header corner close button and footer has Hủy bỏ left of primary', () => {
      const api = {
        getAll: vi.fn(() => of(sampleUsers)),
        getAssignable: vi.fn(() => of([])),
        create: vi.fn(),
        getUserTrustedDevices: vi.fn(() => of([])),
        revokeUserTrustedDevice: vi.fn(),
        revokeAllUserTrustedDevices: vi.fn(),
      };
      TestBed.configureTestingModule({
        imports: [UserManagement],
        providers: [
          provideRouter([]),
          { provide: UsersApi, useValue: api },
          {
            provide: Auth,
            useValue: { user: signal(adminUser), logout: vi.fn(), broadcastUserSuspended: vi.fn() },
          },
          { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
        ],
      });
      const fixture: ComponentFixture<UserManagement> = TestBed.createComponent(UserManagement);
      fixture.detectChanges();

      const addBtn = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find(
        (b) => b.textContent?.includes('Thêm người dùng'),
      );
      expect(addBtn).toBeTruthy();
      addBtn!.click();
      fixture.detectChanges();

      const modal = fixture.nativeElement.querySelector('.user-form-modal') as HTMLElement | null;
      expect(modal).not.toBeNull();
      expect(modal!.querySelectorAll('header button').length).toBe(0);

      const footerButtons = Array.from(modal!.querySelectorAll('footer button')).map((b) =>
        b.textContent?.trim(),
      );
      expect(footerButtons[0]).toBe('Hủy bỏ');
      expect(footerButtons[1]).toContain('Tạo người dùng');
    });
  });
});
