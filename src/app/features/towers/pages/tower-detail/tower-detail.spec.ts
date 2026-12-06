import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { AppstoreOutline, ArrowLeftOutline, AuditOutline, EnvironmentOutline, FilterOutline, ReloadOutline, SearchOutline } from '@ant-design/icons-angular/icons';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { TowerHistory } from '../../../../models/assets.models';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { TowersApi } from '../../data-access/towers-api';
import { TowerDetail } from './tower-detail';

const history = (anomalyPage = 1, maintenancePage = 1): TowerHistory => ({
  tower: { id: 't1', regionId: 'r1', regionName: 'Hải Phòng', towerCode: 'T-01', latitude: 20.8, longitude: 106.6 },
  anomalies: [{ id: 'a1', mediaId: 'm1', missionId: 'ms1', categoryName: 'Nứt sứ', validationStatus: 'Pending', aiSource: 'yolo', detectedAt: '2026-10-02T00:00:00Z' }],
  maintenanceHistory: [],
  stats: { totalAnomalies: 4, pendingAnomalies: 1, confirmedAnomalies: 2, openAnomalies: 3, totalTickets: 5, openTickets: 1, inProgressTickets: 1, activeTickets: 2 },
  anomaliesPagination: { page: anomalyPage, pageSize: 20, totalItems: 41, totalPages: 3 },
  maintenancePagination: { page: maintenancePage, pageSize: 20, totalItems: 0, totalPages: 1 },
});

interface DetailHarness {
  goToAnomalyPage(page: number): void;
  selectTab(tab: 'anomalies' | 'maintenance'): void;
  applyFilters(): void;
  dateRangeInvalid(): boolean;
  filters: { setValue(value: { validationStatus: string; from: string; to: string }): void };
}

describe('TowerDetail', () => {
  let fixture: ComponentFixture<TowerDetail>;
  let api: { history: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn>; setStatus: ReturnType<typeof vi.fn> };
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn> };

  const setup = async (role = 'Analyst') => {
    TestBed.configureTestingModule({
      imports: [TowerDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([AppstoreOutline, ArrowLeftOutline, AuditOutline, EnvironmentOutline, FilterOutline, ReloadOutline, SearchOutline]),
        { provide: TowersApi, useValue: api },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r1', name: 'Hải Phòng' }]) } },
        { provide: LinesApi, useValue: { listAll: () => of([]) } },
        { provide: ToastService, useValue: toast },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role }) } },
      ],
    });
    fixture = TestBed.createComponent(TowerDetail);
    fixture.componentRef.setInput('id', 't1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };

  beforeEach(() => {
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn() };
    api = {
      history: vi.fn().mockReturnValue(of(history())),
      update: vi.fn().mockReturnValue(of(history().tower)),
      setStatus: vi.fn().mockReturnValue(of({ ...history().tower, isActive: false })),
    };
  });

  it('loads GET /towers/{id}/history for the route id and shows live counts', async () => {
    await setup();
    expect(api.history).toHaveBeenCalledWith('t1', { page: 1, pageSize: 20, validationStatus: undefined, from: undefined, to: undefined });
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('T-01');
    expect(el.querySelector('#tower-tab-anomalies')?.textContent).toContain('Bất thường');
    expect(el.querySelector('#tower-tab-anomalies')?.textContent).toContain('1');
    expect(text).toContain('Nứt sứ');
  });

  it('sends filters and resets paging when they are applied', async () => {
    await setup();
    const component = fixture.componentInstance as unknown as DetailHarness;
    component.goToAnomalyPage(2);
    expect(api.history).toHaveBeenLastCalledWith('t1', expect.objectContaining({ page: 2 }));
    component.filters.setValue({ validationStatus: 'Confirmed', from: '2026-10-01', to: '2026-10-31' });
    component.applyFilters();
    expect(api.history).toHaveBeenLastCalledWith('t1', { page: 1, pageSize: 20, validationStatus: 'Confirmed', from: '2026-10-01', to: '2026-10-31' });
  });

  it('blocks an inverted date range', async () => {
    await setup();
    const component = fixture.componentInstance as unknown as DetailHarness;
    const calls = api.history.mock.calls.length;
    component.filters.setValue({ validationStatus: '', from: '2026-10-31', to: '2026-10-01' });
    component.applyFilters();
    expect(component.dateRangeInvalid()).toBe(true);
    expect(api.history).toHaveBeenCalledTimes(calls);
  });

  it('keeps a separate page per tab', async () => {
    await setup();
    const component = fixture.componentInstance as unknown as DetailHarness;
    // The backend applies one page number to both lists.
    api.history.mockReturnValue(of(history(3, 3)));
    component.goToAnomalyPage(3);
    component.selectTab('maintenance');
    expect(api.history).toHaveBeenLastCalledWith('t1', expect.objectContaining({ page: 1 }));
  });

  it('FE-REQ-201: 403 no longer shows the old "ngoài phạm vi khu vực" text (out-of-scope reads are 404)', async () => {
    api.history.mockReturnValue(throwError(() => ({ status: 403, error: { message: 'Forbidden' } })));
    await setup();
    expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('ngoài phạm vi khu vực');
  });

  it('shows a not-found state for 404', async () => {
    api.history.mockReturnValue(throwError(() => ({ status: 404, error: { message: 'Tower not found' } })));
    await setup();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Không tìm thấy cột điện');
  });

  it('renders "Quay lại Bản đồ GIS" button when from="gis"', async () => {
    TestBed.configureTestingModule({
      imports: [TowerDetail],
      providers: [
        provideRouter([]),
        provideNzIcons([AppstoreOutline, ArrowLeftOutline, AuditOutline, EnvironmentOutline, FilterOutline, ReloadOutline, SearchOutline]),
        { provide: TowersApi, useValue: api },
        { provide: Auth, useValue: { user: () => ({ id: 'u1', role: 'Analyst' }) } },
      ],
    });
    fixture = TestBed.createComponent(TowerDetail);
    fixture.componentRef.setInput('id', 't1');
    fixture.componentRef.setInput('from', 'gis');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const actions = (fixture.nativeElement as HTMLElement).querySelector('.head-actions');
    expect(actions?.textContent).toContain('Quay lại Bản đồ GIS');
    const gisLink = actions?.querySelector('a[href="/gis"]');
    expect(gisLink).not.toBeNull();
  });

  it('shows Người duyệt instead of Nguồn in anomalies tab and renders — when unreviewed', async () => {
    api.history.mockReturnValue(
      of({
        ...history(),
        anomalies: [
          {
            id: 'a1',
            mediaId: 'm1',
            missionId: 'ms1',
            categoryName: 'Nứt sứ',
            confidenceScore: 0.91,
            validationStatus: 'Pending',
            aiSource: 'yolo',
            detectedAt: '2026-10-02T00:00:00Z',
            validatedByName: 'Người không hợp lệ',
          },
          {
            id: 'a2',
            mediaId: 'm2',
            missionId: 'ms2',
            categoryName: 'Rỉ sét',
            confidenceScore: 0.88,
            validationStatus: 'Confirmed',
            aiSource: 'yolo',
            detectedAt: '2026-10-03T00:00:00Z',
            validatedByName: 'Trần Minh Anh',
          },
        ],
      }),
    );

    await setup();
    const el = fixture.nativeElement as HTMLElement;
    const headers = Array.from(el.querySelectorAll('thead th')).map((th) => th.textContent?.trim());
    expect(headers).toContain('Người duyệt');
    expect(headers).not.toContain('Nguồn');
    expect(el.textContent).not.toContain('Mô hình AI');
    expect(el.textContent).toContain('Trần Minh Anh');

    const rows = Array.from(el.querySelectorAll('tbody tr'));
    const pendingReviewerCell = rows[1].querySelectorAll('td')[3].textContent?.trim();
    const confirmedReviewerCell = rows[0].querySelectorAll('td')[3].textContent?.trim();
    expect(pendingReviewerCell).toBe('—');
    expect(confirmedReviewerCell).toBe('Trần Minh Anh');
  });

  it('removes Vật tư, strips [AI Review] from description, and adds Chi tiết action link in maintenance tab', async () => {
    api.history.mockReturnValue(
      of({
        ...history(),
        maintenanceHistory: [
          {
            id: 'tk-1',
            ticketCode: 'MT-2026-001',
            anomalyId: 'a1',
            status: 'Open',
            priority: 'High',
            description: '[AI Review] Thay sứ cách điện bị nứt',
            managerId: 'mgr-1',
            createdAt: '2026-10-02T00:00:00Z',
            dueDate: '2026-10-10T00:00:00Z',
            proofs: [{ id: 'p1', proofType: 'After', fileUrl: '/p1.jpg', technicianNotes: '', uploadedAt: '2026-10-05T00:00:00Z' }],
            materials: [{ id: 'mat-1', componentCode: 'INS', componentName: 'Sứ', quantityUsed: 2, unit: 'cái', loggedAt: '2026-10-05T00:00:00Z' }],
          },
        ],
        maintenancePagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
      }),
    );

    await setup();
    const component = fixture.componentInstance as unknown as DetailHarness;
    component.selectTab('maintenance');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const headers = Array.from(el.querySelectorAll('#tower-panel-maintenance thead th')).map((th) => th.textContent?.trim());
    expect(headers).toEqual(['Mã phiếu', 'Mô tả', 'Ưu tiên', 'Trạng thái', 'Hạn xử lý', 'Hoàn thành', 'Thao tác']);
    expect(el.textContent).not.toContain('vật tư');
    expect(el.textContent).not.toContain('Vật tư');
    expect(el.textContent).not.toContain('[AI Review]');
    expect(el.textContent).toContain('Thay sứ cách điện bị nứt');
    expect(el.textContent).toContain('1 minh chứng');

    const detailLink = el.querySelector<HTMLAnchorElement>('#tower-panel-maintenance a.app-btn-action[href="/maintenance/tk-1"]');
    expect(detailLink?.textContent?.trim()).toBe('Chi tiết');
  });

  it('shows Chỉnh sửa and Ngừng hoạt động / Kích hoạt lại only for Manager/SystemAdmin and toggles status in place', async () => {
    await setup('Analyst');
    const analystHead = (fixture.nativeElement as HTMLElement).querySelector('.head-actions');
    expect(analystHead?.textContent).not.toContain('Chỉnh sửa');
    expect(analystHead?.textContent).not.toContain('Ngừng hoạt động');

    TestBed.resetTestingModule();
    await setup('Manager');
    const historyCallsBeforeToggle = api.history.mock.calls.length;
    const host = fixture.nativeElement as HTMLElement;
    const headButtons = Array.from(host.querySelectorAll<HTMLButtonElement>('.head-actions button'));
    expect(headButtons.map((b) => b.textContent?.trim())).toEqual(['Chỉnh sửa', 'Ngừng hoạt động']);

    const toggleBtn = headButtons.find((b) => b.textContent?.trim() === 'Ngừng hoạt động')!;
    toggleBtn.click();
    fixture.detectChanges();

    const confirmBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('app-tower-confirm-dialog button'))
      .find((b) => b.textContent?.trim() === 'Ngừng hoạt động')!;
    confirmBtn.click();
    fixture.detectChanges();

    expect(api.setStatus).toHaveBeenCalledWith('t1', false);
    expect(toast.success).toHaveBeenCalledWith('Đã ngừng hoạt động cột điện thành công.');
    expect(api.history).toHaveBeenCalledTimes(historyCallsBeforeToggle + 1);
  });
});
