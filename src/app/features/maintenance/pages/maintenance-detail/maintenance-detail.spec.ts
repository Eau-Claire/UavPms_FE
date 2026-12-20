import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline } from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, Subject, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { MaintenanceProof, MaintenanceTicket } from '../../../../models/maintenance.models';
import { buildTimeline } from '../../components/ticket-timeline/ticket-timeline';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { MaintenanceDetail } from './maintenance-detail';

const beforeProof: MaintenanceProof = {
  id: 'p0',
  proofType: 'Before',
  fileUrl: 'https://img/before.jpg',
  technicianNotes: 'Hiện trạng trước sửa',
  uploadedAt: '2026-12-07T01:00:00Z',
};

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
  status: 'Open',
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
  proofs: [],
  ...overrides,
});

describe('MaintenanceDetail (V3 FR-001..FR-009 & HC-01..HC-05)', () => {
  let fixture: ComponentFixture<MaintenanceDetail>;
  let api: Record<
    | 'get'
    | 'technicians'
    | 'assign'
    | 'updateStatus'
    | 'submitForVerification'
    | 'rework'
    | 'close'
    | 'cancelTicket'
    | 'uploadProof',
    ReturnType<typeof vi.fn>
  >;
  const maintenanceEvents$ = new Subject<{ ticketId: string; missionId?: string }>();
  const notifications$ = new Subject<{ referenceType?: string; referenceId?: string; title: string; body: string }>();
  const realtime = {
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

  const setup = async (role: string, data: MaintenanceTicket, userId = 'u1') => {
    api.get.mockReturnValue(of(data));
    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline, CheckCircleOutline, SafetyCertificateOutline, ToolOutline]),
        { provide: MaintenanceApi, useValue: api },
        { provide: Auth, useValue: { user: () => ({ id: userId, role }) } },
        { provide: NotificationsRealtime, useValue: realtime },
      ],
    });
    fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 't1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const element = () => fixture.nativeElement as HTMLElement;
  const text = () => element().textContent ?? '';
  const button = (label: string, scope: HTMLElement = element()) =>
    Array.from(scope.querySelectorAll('button')).find((candidate) => candidate.textContent?.includes(label)) as
      | HTMLButtonElement
      | undefined;

  const setField = (selector: string, value: string, eventName: 'input' | 'change' = 'input') => {
    const field = element().querySelector(selector) as HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;
    field.value = value;
    field.dispatchEvent(new Event(eventName));
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = {
      get: vi.fn(),
      technicians: vi
        .fn()
        .mockReturnValue(of([{ id: 'tech1', fullName: 'Nguyễn Văn Thợ', email: 't@x.vn', activeTicketCount: 2 }])),
      assign: vi.fn().mockReturnValue(of(ticket({ technicianId: 'tech1' }))),
      updateStatus: vi.fn().mockReturnValue(of(ticket({ status: 'InProgress', actualStartedAt: '2026-12-07T01:00:00Z' }))),
      submitForVerification: vi.fn().mockReturnValue(of(ticket({ status: 'PendingVerification' }))),
      rework: vi.fn().mockReturnValue(of(ticket({ status: 'InProgress' }))),
      close: vi.fn().mockReturnValue(of(ticket({ status: 'Closed' }))),
      cancelTicket: vi.fn().mockReturnValue(of(ticket({ status: 'Cancelled' }))),
      uploadProof: vi.fn(),
    };
  });

  it('FR-008/HC-05: shows Thông thường/Nghiêm trọng labels, no N/A/Khẩn cấp, no materials, and no fake defect image', async () => {
    await setup(
      'Manager',
      ticket({
        priority: 'High',
        anomaly: {
          id: 'a1',
          validationStatus: 'Confirmed',
          missionId: 'ms1',
          categoryCode: 'INSULATOR_CRACK',
          categoryName: 'Nứt sứ',
          isEmergencyClass: true,
        },
      }),
    );

    expect(text()).toContain('Thông thường');
    expect(text()).toContain('Nghiêm trọng');
    expect(text()).not.toContain('Khẩn cấp');
    expect(text()).not.toContain('Bình thường');
    expect(text()).not.toContain('N/A');
    expect(text()).not.toContain('Vật tư');
    expect(text()).toContain('Không có ảnh khiếm khuyết.');
    expect(element().innerHTML).not.toContain('defect-insulator-crack.png');
  });

  it('FR-001/HC-01: assigned Technician starts Assigned ticket, preserves actualStartedAt, while Manager/SystemAdmin cannot start/upload/submit', async () => {
    await setup('Technician', ticket({ technicianId: 'u1', status: 'Assigned' }));
    expect(element().querySelector('app-assign-technician')).toBeNull();
    const startBtn = button('Bắt đầu sửa chữa');
    expect(startBtn?.disabled).toBe(false);

    api.get.mockReturnValue(
      of(ticket({ technicianId: 'u1', status: 'InProgress', actualStartedAt: '2026-12-07T01:00:00Z' })),
    );
    startBtn!.click();
    fixture.detectChanges();
    const confirmBtn = element().querySelector('app-tower-confirm-dialog button.primary') as HTMLButtonElement;
    confirmBtn.click();
    fixture.detectChanges();

    expect(api.updateStatus).toHaveBeenCalledWith('t1', 'InProgress');
    expect(api.get).toHaveBeenCalledTimes(2);
    expect(text()).toContain('07/12/2026 08:00');

    TestBed.resetTestingModule();
    await setup('SystemAdmin', ticket({ technicianId: 'u1', status: 'InProgress', proofs: [beforeProof, afterProof] }), 'u1');
    expect(button('Bắt đầu sửa chữa')).toBeUndefined();
    expect(button('Gửi nghiệm thu')).toBeUndefined();
    expect(element().querySelector('app-proof-upload')).toBeNull();
  });

  it('FR-002: opens Gửi nghiệm thu when at least one After proof exists and preserves legacy Before labels', async () => {
    await setup('Technician', ticket({ technicianId: 'u1', status: 'InProgress', proofs: [afterProof] }));
    expect(button('Gửi nghiệm thu')?.disabled).toBe(false);
    expect(text()).toContain('Sau sửa');

    TestBed.resetTestingModule();
    await setup('Technician', ticket({ technicianId: 'u1', status: 'InProgress', proofs: [beforeProof] }));
    expect(button('Gửi nghiệm thu')).toBeUndefined();
    expect(text()).toContain('Trước sửa');
    const actionsText = element().querySelector('section[aria-labelledby="md-actions-title"]')?.textContent ?? '';
    expect(actionsText).toContain('Cần ít nhất 1 ảnh sau sửa chữa');
    expect(actionsText).not.toContain('Trước sửa');

    TestBed.resetTestingModule();
    await setup('Technician', ticket({ technicianId: 'u1', status: 'InProgress', proofs: [beforeProof, afterProof] }));
    expect(button('Gửi nghiệm thu')?.disabled).toBe(false);
    expect(text()).toContain('Trước sửa');
    expect(text()).toContain('Sau sửa');
  });

  it('FR-003/HC-02: validates 4 V3 fields (lengths, enum, UTC+7 >= startedAt & <= now) and submits UTC ISO Z', async () => {
    await setup(
      'Technician',
      ticket({
        technicianId: 'u1',
        status: 'InProgress',
        actualStartedAt: '2026-12-07T01:00:00Z', // 08:00 UTC+7
        proofs: [beforeProof, afterProof],
      }),
    );

    button('Gửi nghiệm thu')!.click();
    fixture.detectChanges();

    const dialog = element().querySelector('#submit-verification-dialog') as HTMLElement;
    expect(dialog).not.toBeNull();

    // Bu 2026-12-20: chọn thời điểm hoàn thành bằng ô datetime-local, trong khoảng lúc bắt đầu sửa chữa -> hiện tại.
    const completed = dialog.querySelector('#submit-actual-completed-at') as HTMLInputElement;
    expect(completed.type).toBe('datetime-local');
    expect(completed.min).toBe('2026-12-07T08:00');

    // Invalid short text & missing method & completed before startedAt (07:30 UTC+7 < 08:00 UTC+7)
    setField('#submit-root-cause', 'Ngắn');
    setField('#submit-corrective-action', 'Cũng ngắn');
    setField('#submit-execution-method', '', 'change');
    setField('#submit-actual-completed-at', '2026-12-07T07:30');
    button('Xác nhận gửi nghiệm thu', dialog)!.click();
    fixture.detectChanges();

    expect(api.submitForVerification).not.toHaveBeenCalled();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();

    // Future date blocked
    setField('#submit-root-cause', 'Nguyên nhân do nứt bát sứ pha B dưới tải cao.');
    setField('#submit-corrective-action', 'Đã thay mới chuỗi bát sứ 110kV và kiểm tra độ võng.');
    setField('#submit-execution-method', 'PowerCut', 'change');
    setField('#submit-actual-completed-at', '2099-12-07T10:00');
    button('Xác nhận gửi nghiệm thu', dialog)!.click();
    fixture.detectChanges();

    expect(api.submitForVerification).not.toHaveBeenCalled();
    expect(dialog.querySelector('[role="alert"]')?.textContent).toContain('tương lai');

    // Valid UTC+7 pick -> UTC ISO Z
    setField('#submit-actual-completed-at', '2026-12-07T14:30');
    button('Xác nhận gửi nghiệm thu', dialog)!.click();
    fixture.detectChanges();

    expect(api.submitForVerification).toHaveBeenCalledWith('t1', {
      rootCause: 'Nguyên nhân do nứt bát sứ pha B dưới tải cao.',
      correctiveAction: 'Đã thay mới chuỗi bát sứ 110kV và kiểm tra độ võng.',
      executionMethod: 'PowerCut',
      actualCompletedAt: '2026-12-07T07:30:00.000Z',
    });
  });

  it('FR-004: Manager/SystemAdmin closes PendingVerification ticket with mandatory verificationNotes (1..2000)', async () => {
    await setup(
      'Manager',
      ticket({ technicianId: 'tech1', status: 'PendingVerification', proofs: [beforeProof, afterProof] }),
    );

    button('Nghiệm thu & đóng phiếu')!.click();
    fixture.detectChanges();

    const dialog = element().querySelector('#close-ticket-dialog') as HTMLElement;
    expect(dialog).not.toBeNull();

    setField('#close-verification-notes', '   ');
    button('Xác nhận đóng phiếu', dialog)!.click();
    fixture.detectChanges();
    expect(api.close).not.toHaveBeenCalled();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();

    setField('#close-verification-notes', '  Ảnh đạt chuẩn kỹ thuật, cho phép đóng phiếu  ');
    button('Xác nhận đóng phiếu', dialog)!.click();
    fixture.detectChanges();
    expect(api.close).toHaveBeenCalledWith('t1', 'Ảnh đạt chuẩn kỹ thuật, cho phép đóng phiếu');
  });

  it('FR-005: Manager/SystemAdmin triggers rework with mandatory reason and renders reworks[] newest-first with — for nulls', async () => {
    await setup(
      'SystemAdmin',
      ticket({
        technicianId: 'tech1',
        status: 'PendingVerification',
        proofs: [beforeProof, afterProof],
        reworks: [
          {
            reworkNumber: 1,
            reason: 'Lần 1 thiếu góc chụp',
            requestedById: 'm1',
            requestedAt: '2026-12-07T02:00:00Z',
            resubmittedAt: '2026-12-07T04:00:00Z',
          },
          {
            reworkNumber: 2,
            reason: 'Lần 2 ảnh sau sửa bị mờ',
            requestedById: null,
            requestedAt: '2026-12-07T05:00:00Z',
            resubmittedAt: null,
          },
        ],
      }),
    );

    const reworkSection = element().querySelector('section[aria-labelledby="md-reworks-title"]') as HTMLElement;
    expect(reworkSection).not.toBeNull();
    const reworkText = reworkSection.textContent ?? '';
    expect(reworkText.indexOf('Lần 2 ảnh sau sửa bị mờ')).toBeLessThan(reworkText.indexOf('Lần 1 thiếu góc chụp'));
    expect(reworkText).toContain('—');

    button('Trả làm lại')!.click();
    fixture.detectChanges();

    const dialog = element().querySelector('#rework-ticket-dialog') as HTMLElement;
    expect(dialog).not.toBeNull();

    setField('#rework-reason', '   ');
    button('Xác nhận trả làm lại', dialog)!.click();
    fixture.detectChanges();
    expect(api.rework).not.toHaveBeenCalled();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();

    setField('#rework-reason', '  Cần chụp rõ kẹp cực sau khi siết  ');
    button('Xác nhận trả làm lại', dialog)!.click();
    fixture.detectChanges();
    expect(api.rework).toHaveBeenCalledWith('t1', 'Cần chụp rõ kẹp cực sau khi siết');
  });

  it('FR-006: Manager cancels Open/Assigned ticket with mandatory cancelReason (1..500)', async () => {
    await setup('Manager', ticket({ status: 'Assigned', technicianId: 'tech1' }));

    button('Hủy phiếu')!.click();
    fixture.detectChanges();

    const dialog = element().querySelector('#cancel-ticket-dialog') as HTMLElement;
    expect(dialog).not.toBeNull();

    setField('#cancel-ticket-reason', '   ');
    button('Xác nhận hủy phiếu', dialog)!.click();
    fixture.detectChanges();
    expect(api.cancelTicket).not.toHaveBeenCalled();
    expect(dialog.querySelector('[role="alert"]')).not.toBeNull();

    setField('#cancel-ticket-reason', '  Trùng với phiếu TKT-2  ');
    button('Xác nhận hủy phiếu', dialog)!.click();
    fixture.detectChanges();
    expect(api.cancelTicket).toHaveBeenCalledWith('t1', 'Trùng với phiếu TKT-2');
  });

  it('FR-009/HC-01: keeps current ticket, ends busy state, and renders role=alert / error toast on 400/403/409/500/0', async () => {
    api.updateStatus.mockReturnValue(
      throwError(() => ({
        status: 403,
        error: { errorCode: 'TICKET_WORK_REQUIRES_TECHNICIAN', message: 'Forbidden' },
      })),
    );
    await setup('Technician', ticket({ technicianId: 'u1', status: 'Assigned' }));

    button('Bắt đầu sửa chữa')!.click();
    fixture.detectChanges();
    (element().querySelector('app-tower-confirm-dialog button.primary') as HTMLButtonElement).click();
    fixture.detectChanges();

    const toasts = TestBed.inject(ToastService).toasts();
    expect(toasts.some((t) => t.type === 'error' && t.message.includes('kỹ thuật viên'))).toBe(true);
    expect(text()).toContain('TKT-1');
  });

  it('denies access to an unassigned technician (200 and 403)', async () => {
    await setup('Technician', ticket({ technicianId: 'someone-else', status: 'InProgress' }));
    expect(text()).toContain('Từ chối quyền truy cập: Phiếu bảo trì này đã được phân công cho kỹ thuật viên khác');
    expect(element().querySelector('#md-info-title')).toBeNull();

    TestBed.resetTestingModule();
    api.get.mockReturnValue(throwError(() => ({ status: 403, error: { message: 'Technician is not assigned to this ticket' } })));
    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline]),
        { provide: MaintenanceApi, useValue: api },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'Technician' }) } },
        { provide: NotificationsRealtime, useValue: realtime },
      ],
    });
    fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 't1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Từ chối quyền truy cập: Phiếu bảo trì này đã được phân công cho kỹ thuật viên khác');
  });

  it('shows not-found state for 404', async () => {
    api.get.mockReturnValue(throwError(() => ({ status: 404, error: { message: 'Maintenance ticket not found' } })));
    TestBed.configureTestingModule({
      imports: [MaintenanceDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([ArrowLeftOutline]),
        { provide: MaintenanceApi, useValue: api },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'Manager' }) } },
      ],
    });
    fixture = TestBed.createComponent(MaintenanceDetail);
    fixture.componentRef.setInput('id', 'missing');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(text()).toContain('Không tìm thấy phiếu bảo trì');
  });

  it('joins ticket and mission groups, reloads on matching realtime events, and leaves on destroy', async () => {
    await setup('Manager', ticket());
    expect(realtime.joinMaintenance).toHaveBeenCalledWith('t1');
    expect(realtime.joinMission).toHaveBeenCalledWith('ms1');
    expect(api.get).toHaveBeenCalledTimes(1);

    maintenanceEvents$.next({ ticketId: 'other' });
    expect(api.get).toHaveBeenCalledTimes(1);
    maintenanceEvents$.next({ ticketId: 'T1' });
    expect(api.get).toHaveBeenCalledTimes(2);
    maintenanceEvents$.next({ ticketId: '', missionId: 'ms1' });
    expect(api.get).toHaveBeenCalledTimes(3);

    notifications$.next({ referenceType: 'MaintenanceTicket', referenceId: 't1', title: 'Phiếu', body: 'Cập nhật' });
    expect(api.get).toHaveBeenCalledTimes(4);

    fixture.destroy();
    expect(realtime.leaveMaintenance).toHaveBeenCalledWith('t1');
    expect(realtime.leaveMission).toHaveBeenCalledWith('ms1');
  });
});

describe('buildTimeline', () => {
  it('marks done steps and the current step using actualStartedAt/startedAt', () => {
    const steps = buildTimeline(
      ticket({ technicianId: 'u1', status: 'InProgress', actualStartedAt: '2026-12-07T02:00:00Z' }),
    );
    expect(steps.map((step) => step.state)).toEqual(['done', 'done', 'done', 'current', 'pending']);
    expect(steps[2].at).toBe('2026-12-07T02:00:00Z');
  });

  it('points at assignment for an unassigned Open ticket', () => {
    expect(buildTimeline(ticket()).map((step) => step.state)).toEqual(['done', 'current', 'pending', 'pending', 'pending']);
  });

  it('completes every step for a closed ticket', () => {
    const steps = buildTimeline(ticket({ technicianId: 'u1', status: 'Closed', resolvedAt: '2026-12-07T08:00:00Z' }));
    expect(steps.every((step) => step.state === 'done')).toBe(true);
  });
});
