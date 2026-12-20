import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { roleLabel } from '../../../../core/auth/roles';
import { ToastService } from '../../../../core/toast/toast.service';
import { AuthUser } from '../../../../models/auth.models';
import { UserRecord } from '../../../../models/users.models';
import { roleLabelVietnamese } from '../../../../shared/status/status';
import { formatMediaTimestamp } from '../../../../shared/utils';
import { UsersApi } from '../../../users/data-access/users-api';
import { UserManagement } from '../../../users/pages/user-management/user-management';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi, ReviewMedia } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

interface CompiledComponentMeta {
  readonly ɵcmp?: {
    readonly styles?: readonly string[];
  };
}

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
  {
    id: 'u-2',
    username: 'manager1',
    fullName: 'Trần Minh Quân',
    email: 'quan.tm@evn.vn',
    phone: '0912345679',
    role: 'Manager',
    status: 'Active',
    createdAt: '2026-11-29T00:00:00Z',
  },
];

function setupMediaReview(
  rows: readonly ReviewMedia[],
  options: { catalog?: boolean; selectedMediaId?: string | null } = {},
) {
  const catalog = options.catalog ?? false;
  const selectedMediaId = options.selectedMediaId ?? null;
  const api = {
    list: vi.fn(() => of(rows)),
    markClean: vi.fn(() => of(null)),
    capture: vi.fn(() => of(null)),
    createManual: vi.fn(() => of(null)),
    categories: vi.fn(() => of([{ code: 'INS', name: 'Vỡ sứ' }])),
  };

  TestBed.configureTestingModule({
    imports: [MissionMediaReview],
    providers: [
      provideRouter([]),
      {
        provide: ActivatedRoute,
        useValue: {
          parent: { snapshot: { paramMap: convertToParamMap({ id: 'm-256' }) } },
          snapshot: {
            data: catalog
              ? { embeddedMediaReview: true, mediaCatalog: true }
              : { mediaReviewFile: Boolean(selectedMediaId) },
            paramMap: convertToParamMap(
              selectedMediaId ? { missionId: 'm-256', mediaId: selectedMediaId } : { missionId: 'm-256' },
            ),
            queryParamMap: convertToParamMap({}),
          },
        },
      },
      { provide: Auth, useValue: { user: () => ({ id: 'u-ana', role: 'Analyst' }) } },
      { provide: MissionMediaReviewApi, useValue: api },
      {
        provide: AnomalyApi,
        useValue: {
          getMissionTargets: () => of([{ towerId: 't-1', towerCode: 'VT-01' }]),
          getMissionSpans: () => of([{ spanId: 's-1', spanCode: 'KC-01' }]),
        },
      },
    ],
  });

  const fixture = TestBed.createComponent(MissionMediaReview);
  fixture.detectChanges();
  return { fixture, host: fixture.nativeElement as HTMLElement, api };
}

describe('FE-REQ-256 UI visual calibration & role labels (K1, K3, K4, K5)', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-001 (K1): renders uniform 1-line meta on media catalog cards without "0 giây" or "0 khiếm khuyết"', () => {
    const rows: readonly ReviewMedia[] = [
      {
        id: 'img-clean',
        kind: 'image',
        fileName: 'IMG_001.jpg',
        fileUrl: '/img-1.jpg',
        aiProcessingStatus: 'Completed',
        reviewStatus: 'Pending',
        parentMediaId: null,
        timestampSeconds: null,
        detectedCount: 0,
      },
      {
        id: 'vid-1',
        kind: 'video',
        fileName: 'VID_001.mp4',
        fileUrl: '/vid-1.mp4',
        aiProcessingStatus: 'Completed',
        reviewStatus: 'HasAnomalies',
        parentMediaId: null,
        timestampSeconds: null,
        detectedCount: 2,
      },
      {
        id: 'frame-9',
        kind: 'image',
        fileName: 'frame_9.jpg',
        fileUrl: '/frame-9.jpg',
        aiProcessingStatus: 'Skipped',
        reviewStatus: 'HasAnomalies',
        parentMediaId: 'vid-1',
        timestampSeconds: 9.4,
        detectedCount: 2,
      },
      {
        id: 'frame-0',
        kind: 'image',
        fileName: 'frame_0.jpg',
        fileUrl: '/frame-0.jpg',
        aiProcessingStatus: 'Skipped',
        reviewStatus: 'Pending',
        parentMediaId: 'vid-1',
        timestampSeconds: 0,
        detectedCount: 0,
      },
    ];

    const { host, fixture } = setupMediaReview(rows, { catalog: true });
    // Bu 2026-12-20: không còn tab Tất cả; mặc định Chờ thẩm định, thẻ có khiếm khuyết nằm ở tab riêng.
    const meta = (card: Element) => card.querySelector('.media-catalog-meta')?.textContent?.trim();
    const pending = Array.from(host.querySelectorAll<HTMLElement>('.media-catalog-card'));
    expect(pending).toHaveLength(2);
    expect(host.textContent).not.toContain('0 giây');
    expect(host.textContent).not.toContain('0 khiếm khuyết');
    expect(meta(pending[0])).toBe('Chưa có khiếm khuyết');
    expect(meta(pending[1])).toBe('00:00 · Chưa có khiếm khuyết');

    Array.from(host.querySelectorAll<HTMLButtonElement>('.review-status-tabs button[role="tab"]'))
      .find((tab) => tab.textContent?.includes('Có khiếm khuyết'))
      ?.click();
    fixture.detectChanges();
    const withDefects = Array.from(host.querySelectorAll<HTMLElement>('.media-catalog-card'));
    expect(withDefects).toHaveLength(2);
    expect(host.textContent).not.toContain('0 giây');
    expect(meta(withDefects[0])).toBe('2 khiếm khuyết');
    expect(meta(withDefects[1])).toBe('00:09 · 2 khiếm khuyết');
  });

  it('FR-001 (K1): pins "Mở tư liệu" to the bottom of media cards with 0px left padding', () => {
    const styles = ((MissionMediaReview as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).toMatch(/\.media-catalog-card[^{]*\{[^}]*display:\s*flex[^}]*flex-direction:\s*column/s);
    expect(styles).toMatch(/\.media-catalog-body[^{]*a\.app-btn-action[^{]*\{[^}]*margin-top:\s*auto/s);
    expect(styles).toMatch(/\.media-catalog-body[^{]*a\.app-btn-action[^{]*\{[^}]*padding-left:\s*0/s);
  });

  it('FR-002 (K3): formats video timestamps via shared floor mm:ss helper', () => {
    expect(formatMediaTimestamp(0)).toBe('00:00');
    expect(formatMediaTimestamp(8.835688)).toBe('00:08');
    expect(formatMediaTimestamp(125)).toBe('02:05');
    expect(formatMediaTimestamp(null)).toBe('—');
    expect(formatMediaTimestamp(undefined)).toBe('—');
  });

  it('FR-002 (K3): formats timestamps as mm:ss, labels captured frames as "Chụp thủ công", uses D8 instruction, and keeps <dd> in primary text color', () => {
    const rows: readonly ReviewMedia[] = [
      {
        id: 'vid-1',
        kind: 'video',
        fileUrl: '/vid-1.mp4',
        aiProcessingStatus: 'Completed',
        reviewStatus: 'Pending',
        parentMediaId: null,
        timestampSeconds: null,
        detectedCount: 0,
      },
      {
        id: 'frame-1',
        kind: 'image',
        fileUrl: '/frame-1.jpg',
        aiProcessingStatus: 'Skipped',
        reviewStatus: 'Pending',
        parentMediaId: 'vid-1',
        timestampSeconds: 8.835688,
        detectedCount: 0,
      },
    ];

    const { fixture, host } = setupMediaReview(rows, { selectedMediaId: 'frame-1' });
    const panel = host.querySelector<HTMLElement>('[data-selected-media-id="frame-1"]');
    expect(panel).not.toBeNull();
    expect(host.textContent).not.toContain('8.835688');
    expect(panel?.textContent).toContain('00:08');
    expect(host.querySelector('.media-thumbnail .media-number')?.textContent?.trim()).toBe('00:08');
    expect(panel?.textContent).toContain('Chụp thủ công');
    expect(panel?.textContent).not.toContain('Không phân tích AI');

    const openManualBtn = Array.from(host.querySelectorAll('button')).find(
      (btn) => btn.textContent?.trim() === 'Tạo khiếm khuyết thủ công',
    );
    expect(openManualBtn).toBeDefined();
    openManualBtn?.click();
    fixture.detectChanges();

    expect(panel?.textContent).toContain('Kéo trên ảnh để khoanh vùng lỗi. Lưu sẽ tạo phiếu bảo trì.');
    expect(panel?.textContent).not.toContain('Kéo trên ảnh để khoanh vùng (không bắt buộc).');
    expect(panel?.textContent).not.toContain('Khi lưu thành công, khiếm khuyết được xác nhận và hệ thống tạo phiếu bảo trì.');

    const styles = ((MissionMediaReview as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).not.toMatch(/\bdd\s*\{[^}]*color:\s*var\(--color-brand-primary\)/s);
  });

  it('FR-003 (K4/D6): removes 3 redundant texts from UserManagement create modal and removes monospace font from password', () => {
    const usersApi = {
      getAll: vi.fn(() => of(sampleUsers)),
      getAssignable: vi.fn(() => of([])),
      create: vi.fn(() => of(null)),
      getUserTrustedDevices: vi.fn(() => of([])),
      revokeUserTrustedDevice: vi.fn(() => of(null)),
      revokeAllUserTrustedDevices: vi.fn(() => of(null)),
    };

    TestBed.configureTestingModule({
      imports: [UserManagement],
      providers: [
        provideRouter([]),
        { provide: UsersApi, useValue: usersApi },
        { provide: Auth, useValue: { user: signal(adminUser), logout: vi.fn(), broadcastUserSuspended: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });

    const fixture = TestBed.createComponent(UserManagement);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const addBtn = Array.from(host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Thêm người dùng'),
    );
    expect(addBtn).toBeDefined();
    addBtn?.click();
    fixture.detectChanges();

    const modal = host.querySelector<HTMLElement>('.user-form-modal');
    expect(modal).not.toBeNull();
    const modalText = modal?.textContent ?? '';
    expect(modalText).not.toContain('Điền thông tin tài khoản người dùng mới trong hệ thống UAV-PMS');
    expect(modalText).not.toContain('(An toàn & Đạt chuẩn)');
    expect(modalText).not.toContain('Tài khoản được cấu hình tự động xác thực email để tránh lỗi đăng nhập.');
    expect(modalText).toContain('Mật khẩu khởi tạo');

    const pwdEl = modal?.querySelector<HTMLElement>('.pwd-code');
    expect(pwdEl).not.toBeNull();
    expect(pwdEl?.className).not.toMatch(/mono/);

    const styles = ((UserManagement as unknown as CompiledComponentMeta).ɵcmp?.styles ?? []).join('\n');
    expect(styles).not.toMatch(/\.pwd-code[^{]*\{[^}]*monospace/s);
  });

  it('FR-004 (K5/D1): maps all 5 roles via shared map (Inspector -> "Kiểm tra viên", Manager -> "Quản lý vận hành") and removes "Phi công" from UserManagement', () => {
    expect(roleLabelVietnamese('SystemAdmin')).toBe('Quản trị hệ thống');
    expect(roleLabelVietnamese('Manager')).toBe('Quản lý vận hành');
    expect(roleLabelVietnamese('Inspector')).toBe('Kiểm tra viên');
    expect(roleLabelVietnamese('Analyst')).toBe('Chuyên viên phân tích');
    expect(roleLabelVietnamese('Technician')).toBe('Kỹ thuật viên');
    expect(roleLabel('Inspector')).toBe('Kiểm tra viên');
    expect(roleLabel('Manager')).toBe('Quản lý vận hành');

    const usersApi = {
      getAll: vi.fn(() => of(sampleUsers)),
      getAssignable: vi.fn(() => of([])),
      create: vi.fn(() => of(null)),
      getUserTrustedDevices: vi.fn(() => of([])),
      revokeUserTrustedDevice: vi.fn(() => of(null)),
      revokeAllUserTrustedDevices: vi.fn(() => of(null)),
    };

    TestBed.configureTestingModule({
      imports: [UserManagement],
      providers: [
        provideRouter([]),
        { provide: UsersApi, useValue: usersApi },
        { provide: Auth, useValue: { user: signal(adminUser), logout: vi.fn(), broadcastUserSuspended: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    });

    const fixture = TestBed.createComponent(UserManagement);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Kiểm tra viên');
    expect(host.textContent).not.toContain('Phi công');
  });
});
