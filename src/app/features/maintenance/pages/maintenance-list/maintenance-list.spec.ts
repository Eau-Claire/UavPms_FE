import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ReloadOutline, RightOutline } from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of, Subject, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { MaintenanceList } from './maintenance-list';

const ticket = (overrides: Partial<MaintenanceTicket> = {}): MaintenanceTicket => ({
  id: 't1',
  ticketCode: 'TKT-20261207-0001',
  anomalyId: 'a1',
  managerId: 'm1',
  status: 'Open',
  priority: 'High',
  description: '[AI Review] Nứt sứ cách điện',
  createdAt: '2026-12-07T00:00:00Z',
  proofs: [],
  ...overrides,
});

describe('MaintenanceList (V3 FR-008 & 1-based pagination)', () => {
  const maintenanceEvents$ = new Subject<{ ticketId: string }>();
  let fixture: ComponentFixture<MaintenanceList>;
  let api: { list: ReturnType<typeof vi.fn>; mine: ReturnType<typeof vi.fn>; technicians: ReturnType<typeof vi.fn> };

  const setup = async (role: string) => {
    TestBed.configureTestingModule({
      imports: [MaintenanceList],
      providers: [
        provideRouter([]),
        provideNzIcons([ReloadOutline, RightOutline]),
        { provide: MaintenanceApi, useValue: api },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role }) } },
        {
          provide: NotificationsRealtime,
          useValue: {
            connect: vi.fn(),
            joinMaintenanceList: vi.fn(),
            leaveMaintenanceList: vi.fn(),
            maintenanceEvents$: maintenanceEvents$.asObservable(),
            notifications$: new Subject().asObservable(),
          },
        },
      ],
    });
    fixture = TestBed.createComponent(MaintenanceList);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  const el = () => fixture.nativeElement as HTMLElement;
  const text = () => el().textContent ?? '';

  const setSelect = (id: string, value: string) => {
    const select = el().querySelector(`#${id}`) as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };

  beforeEach(() => {
    api = {
      list: vi.fn().mockReturnValue(
        of({
          items: [
            ticket({ id: 't1', ticketCode: 'TKT-HIGH', priority: 'High' }),
            ticket({ id: 't2', ticketCode: 'TKT-EMG', status: 'InProgress', priority: 'Emergency', technicianId: 'tech1' }),
            ticket({ id: 't3', ticketCode: 'TKT-LOW', priority: 'Low' }),
            ticket({ id: 't4', ticketCode: 'TKT-UNK', priority: '' }),
          ],
          totalCount: 45,
          page: 1,
          pageSize: 10,
        }),
      ),
      mine: vi.fn().mockReturnValue(
        of([
          ticket({ id: 'm1', ticketCode: 'TKT-MY-EMG', technicianId: 'u1', status: 'InProgress', priority: 'Emergency' }),
          ticket({ id: 'm2', ticketCode: 'TKT-MY-LOW', technicianId: 'u1', status: 'Closed', priority: 'Low' }),
        ]),
      ),
      technicians: vi.fn().mockReturnValue(
        of([{ id: 'tech1', fullName: 'Nguyễn Văn Thợ', email: 't@x.vn', activeTicketCount: 2 }]),
      ),
    };
  });

  it('loads page 1 (1-based) and renders FR-008 priority labels without Khẩn cấp, Bình thường, or N/A', async () => {
    await setup('Manager');
    expect(api.list).toHaveBeenCalledWith({ page: 1, pageSize: 10, status: '', priority: '' });
    expect(api.mine).not.toHaveBeenCalled();

    expect(text()).toContain('TKT-HIGH');
    expect(text()).toContain('TKT-EMG');
    expect(text()).toContain('Nghiêm trọng');
    expect(text()).toContain('Thông thường');
    expect(text()).toContain('Nguyễn Văn Thợ');
    expect(text()).not.toContain('Khẩn cấp');
    expect(text()).not.toContain('Bình thường');
    expect(text()).not.toContain('N/A');

    const unknownRow = Array.from(el().querySelectorAll('tbody tr')).find((r) => r.textContent?.includes('TKT-UNK'));
    expect(unknownRow?.querySelector('td:nth-child(3)')?.textContent?.trim()).toBe('—');
  });

  it('sends 1-based page and ?priority=Emergency, and filters Thông thường client-side without ?priority=Normal', async () => {
    await setup('SystemAdmin');
    const page2Btn = el().querySelector('app-pagination button[aria-label="Trang 2"]') as HTMLButtonElement;
    page2Btn.click();
    fixture.detectChanges();
    expect(api.list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2, pageSize: 10 }));

    setSelect('maintenance-status', 'PendingVerification');
    setSelect('maintenance-priority', 'Emergency');
    expect(api.list).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 10,
      status: 'PendingVerification',
      priority: 'Emergency',
    });

    const priorityOptions = Array.from((el().querySelector('#maintenance-priority') as HTMLSelectElement).options).map(
      (opt) => opt.text.trim(),
    );
    expect(priorityOptions).toEqual(['Tất cả mức', 'Nghiêm trọng', 'Thông thường']);

    setSelect('maintenance-status', '');
    setSelect('maintenance-priority', 'Normal');
    expect(api.list).toHaveBeenLastCalledWith({
      page: 1,
      pageSize: 10,
      status: '',
      priority: '',
    });
    expect(text()).toContain('TKT-HIGH');
    expect(text()).toContain('TKT-LOW');
    expect(text()).not.toContain('TKT-EMG');
  });

  it('filters technician /my tickets by status and Emergency vs Thông thường in browser', async () => {
    await setup('Technician');
    expect(api.mine).toHaveBeenCalled();
    expect(api.list).not.toHaveBeenCalled();
    expect(text()).toContain('Phiếu bảo trì của tôi');

    setSelect('maintenance-priority', 'Normal');
    expect(text()).toContain('TKT-MY-LOW');
    expect(text()).not.toContain('TKT-MY-EMG');

    setSelect('maintenance-priority', 'Emergency');
    expect(text()).toContain('TKT-MY-EMG');
    expect(text()).not.toContain('TKT-MY-LOW');

    setSelect('maintenance-priority', '');
    setSelect('maintenance-status', 'Closed');
    expect(text()).not.toContain('TKT-MY-EMG');
    expect(text()).toContain('TKT-MY-LOW');
  });

  it('surfaces real HTTP errors (403/500/0) instead of empty state', async () => {
    for (const err of [
      { status: 403, error: null },
      { status: 500, error: null },
      { status: 0, error: null },
    ]) {
      TestBed.resetTestingModule();
      api.list.mockReturnValue(throwError(() => err));
      await setup('Manager');
      expect(TestBed.inject(ToastService).toasts().some((t) => t.type === 'error')).toBe(true);
      expect(text()).toContain('Thử lại');
    }
  });

  it('reloads the list when a maintenance realtime event arrives', async () => {
    await setup('Manager');
    const callsBefore = api.list.mock.calls.length;
    maintenanceEvents$.next({ ticketId: 't1' });
    expect(api.list.mock.calls.length).toBe(callsBefore + 1);
  });

  it('shows read-only list to Inspector and Analyst without fetching technicians', async () => {
    for (const role of ['Inspector', 'Analyst']) {
      TestBed.resetTestingModule();
      await setup(role);
      expect(api.list).toHaveBeenCalled();
      expect(api.mine).not.toHaveBeenCalled();
      expect(api.technicians).not.toHaveBeenCalled();
      expect(text()).toContain('TKT-HIGH');
    }
  });
});
