import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { TransmissionLineDetail } from '../../../../models/lines.models';
import { LinesApi } from '../../data-access/lines-api';
import { RegionsApi } from '../../data-access/regions-api';
import { LineDetail } from './line-detail';

const detail: TransmissionLineDetail = {
  line: {
    id: 'l1', regionId: 'r1', regionName: 'Khu vực A', lineCode: 'L110-A', name: 'Tuyến A', voltageKv: 110,
    description: null, isActive: true, towerCount: 3, activeSpanCount: 1, createdAt: null, updatedAt: null,
  },
  towers: [
    { id: 't1', regionId: 'r1', towerCode: 'C1', latitude: 10, longitude: 106, sequenceOrder: 1, isActive: true },
    { id: 't2', regionId: 'r1', towerCode: 'C2', latitude: 10.01, longitude: 106.01, sequenceOrder: 2, isActive: true },
    { id: 't3', regionId: 'r1', towerCode: 'C3', latitude: 10.02, longitude: 106.02, sequenceOrder: 3, isActive: false },
  ],
  spans: [],
};
const spanPage = {
  items: [{
    id: 's1', transmissionLineId: 'l1', transmissionLineCode: 'L110-A', regionId: 'r1', fromTowerId: 't1', fromTowerCode: 'C1',
    toTowerId: 't2', toTowerCode: 'C2', spanCode: 'L110-A:C1-C2', sequenceOrder: 1, geometry: null, lengthMeters: 1500, isActive: true, createdAt: null,
  }],
  pagination: { page: 1, pageSize: 20, totalItems: 1, totalPages: 1 },
};

interface Harness {
  moveTower(index: number, offset: -1 | 1): void;
  saveOrder(): void;
  reorderError(): string;
  confirmDelete(): void;
  deleteError(): string;
  notFound(): boolean;
}

describe('LineDetail (FE-REQ-201)', () => {
  let fixture: ComponentFixture<LineDetail>;
  let api: Record<'get' | 'listSpans' | 'reorder' | 'delete' | 'update', ReturnType<typeof vi.fn>>;
  let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };

  const setup = async () => {
    TestBed.configureTestingModule({
      imports: [LineDetail],
      providers: [
        provideRouter([]),
        { provide: LinesApi, useValue: api },
        { provide: RegionsApi, useValue: { getAll: () => of([]) } },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(LineDetail);
    fixture.componentRef.setInput('id', 'l1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const harness = () => fixture.componentInstance as unknown as Harness;

  beforeEach(() => {
    toast = { success: vi.fn(), error: vi.fn() };
    api = {
      get: vi.fn().mockReturnValue(of(detail)),
      listSpans: vi.fn().mockReturnValue(of(spanPage)),
      reorder: vi.fn().mockReturnValue(of({ lineId: 'l1' })),
      delete: vi.fn().mockReturnValue(of(undefined)),
      update: vi.fn().mockReturnValue(of(detail.line)),
    };
  });

  it('shows active towers in order, inactive towers apart, and spans from GET /spans', async () => {
    await setup();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('L110-A:C1-C2');
    expect(text).not.toContain('C3');
    const checkbox = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('#line-towers-inactive');
    expect(checkbox).not.toBeNull();
    checkbox?.click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('C3');
    expect(api.listSpans).toHaveBeenCalledWith(expect.objectContaining({ transmissionLineId: 'l1', page: 1 }));
  });

  it('reorders only active towers with the full ordered list', async () => {
    await setup();
    harness().moveTower(0, 1);
    harness().saveOrder();
    expect(api.reorder).toHaveBeenCalledWith('l1', ['t2', 't1']);
  });

  it('shows RESOURCE_IN_ACTIVE_MISSION (409) on reorder', async () => {
    api.reorder.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode: 'RESOURCE_IN_ACTIVE_MISSION' } })));
    await setup();
    harness().moveTower(0, 1);
    harness().saveOrder();
    expect(harness().reorderError()).toContain('nhiệm vụ bay chưa kết thúc');
  });

  it('FR-003/004: deactivates with a full PUT body and keeps the active status on 409', async () => {
    api.update.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode: 'RESOURCE_IN_ACTIVE_MISSION' } })));
    await setup();
    const host = fixture.nativeElement as HTMLElement;
    const activation = [...host.querySelectorAll<HTMLButtonElement>('.head-actions button')]
      .find((button) => button.textContent?.trim() === 'Ngừng hoạt động');
    expect(activation).toBeDefined();
    activation?.click();
    fixture.detectChanges();
    const confirm = [...host.querySelectorAll<HTMLButtonElement>('app-tower-confirm-dialog button')]
      .find((button) => button.textContent?.trim() === 'Ngừng hoạt động');
    expect(confirm).toBeDefined();
    confirm?.click();
    fixture.detectChanges();
    expect(api.update).toHaveBeenCalledWith('l1', { regionId: 'r1', lineCode: 'L110-A', name: 'Tuyến A', voltageKv: 110, description: null, isActive: false });
    expect(api.delete).not.toHaveBeenCalled();
    expect(host.textContent).toContain('nhiệm vụ bay chưa kết thúc');
    expect(host.querySelector('.head-actions')?.textContent).toContain('Ngừng hoạt động');
  });

  it('FR-004: translates LINE_HAS_TOWERS when changing region', async () => {
    api.update.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { errorCode: 'LINE_HAS_TOWERS' } })));
    await setup();
    const subject = fixture.componentInstance as unknown as {
      save(request: unknown): void;
      formError(): string;
    };
    subject.save({ regionId: 'r2', lineCode: 'L110-A', name: 'Tuyến A', voltageKv: 110, isActive: true });
    expect(subject.formError()).toContain('đổi khu vực');
  });

  it('treats 404 (out of scope) as not found', async () => {
    api.get.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404, error: { errorCode: 'NOT_FOUND' } })));
    await setup();
    expect(harness().notFound()).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Không tìm thấy đường dây');
  });

  it('switches horizontal tabs between Vị trí cột and Khoảng cột and links Chi tiết cột with .app-btn-action', async () => {
    await setup();
    const el = fixture.nativeElement as HTMLElement;
    const towersPanel = el.querySelector<HTMLElement>('#line-panel-towers');
    const spansPanel = el.querySelector<HTMLElement>('#line-panel-spans');
    expect(towersPanel?.hidden).toBe(false);
    expect(spansPanel?.hidden).toBe(true);
    expect(towersPanel?.querySelector('a.app-btn-action[href="/towers/t1"]')?.textContent?.trim()).toBe('Chi tiết');

    el.querySelector<HTMLButtonElement>('#line-tab-spans')?.click();
    fixture.detectChanges();
    expect(towersPanel?.hidden).toBe(true);
    expect(spansPanel?.hidden).toBe(false);
  });
});
