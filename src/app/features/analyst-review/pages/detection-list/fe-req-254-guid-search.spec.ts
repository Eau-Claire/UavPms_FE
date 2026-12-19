import { HttpErrorResponse } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem, AnomalyPage } from '../../data-access/anomaly-api';
import { DetectionList } from './detection-list';

const VALID_GUID = '4a05e7ec-fd5b-40ef-9406-5eb43b5e7c56';

const makeAnomaly = (overrides: Partial<AnomalyItem> = {}): AnomalyItem => ({
  id: 'anom-existing-1',
  mediaUrl: 'https://img.local/defect-1.jpg',
  towerId: 'tw-1',
  towerCode: 'SPC_TD_01_001',
  missionCode: 'MS-01',
  missionName: 'Tuần tra tuyến 110kV',
  categoryName: 'Nứt sứ cách điện',
  categoryCode: 'INS_CRACK',
  validationStatus: 'Pending',
  analystNotes: '',
  aiSource: 'YOLOv8',
  analysisRunId: 'run-1',
  executionLocation: 'Cloud',
  supersededById: null,
  createdAt: '2026-12-01T08:00:00Z',
  severity: 3,
  isEmergency: false,
  ...overrides,
});

describe('FE-REQ-254 — DetectionList GUID anomaly search', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const setup = (overrides?: {
    initialItems?: readonly AnomalyItem[];
    getAnomalyById?: ReturnType<typeof vi.fn>;
  }) => {
    const initialItems = overrides?.initialItems ?? [makeAnomaly()];
    const initialPage: AnomalyPage = {
      items: initialItems,
      totalCount: initialItems.length,
      pageIndex: 1,
      pageSize: 20,
      totalPages: 1,
    };

    const listPending = vi.fn().mockReturnValue(of(initialPage));
    const listReviewed = vi.fn().mockReturnValue(of(initialPage));
    const getAnomalyById =
      overrides?.getAnomalyById ?? vi.fn().mockReturnValue(of(makeAnomaly({ id: VALID_GUID })));
    const toastError = vi.fn();

    TestBed.configureTestingModule({
      imports: [DetectionList],
      providers: [
        provideRouter([]),
        {
          provide: AnomalyApi,
          useValue: {
            listPending,
            listReviewed,
            getAnomalyById,
          },
        },
        {
          provide: ActiveLearningGateway,
          useValue: {
            enabled: false,
            isLocalMode: false,
            statusFor: () => null,
            learningStatusFor: () => null,
          },
        },
        {
          provide: ToastService,
          useValue: {
            success: vi.fn(),
            warning: vi.fn(),
            error: toastError,
          },
        },
      ],
    });

    const router = TestBed.inject(Router);
    const navigateSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    const fixture = TestBed.createComponent(DetectionList);
    fixture.detectChanges();

    return { fixture, listPending, listReviewed, getAnomalyById, toastError, navigateSpy };
  };

  const typeSearch = (fixture: ReturnType<typeof setup>['fixture'], value: string) => {
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('input[type="search"]') as HTMLInputElement;
    input.value = value;
    input.dispatchEvent(new Event('input'));
    vi.advanceTimersByTime(350);
    fixture.detectChanges();
  };

  it('FR-001: calls getAnomalyById and navigates to /ai-review/:id when a valid GUID is pasted', () => {
    const targetItem = makeAnomaly({ id: VALID_GUID, categoryName: 'Rỉ sét thanh giằng' });
    const getAnomalyById = vi.fn().mockReturnValue(of(targetItem));
    const { fixture, listPending, navigateSpy } = setup({ getAnomalyById });

    expect(listPending).toHaveBeenCalledTimes(1);

    typeSearch(fixture, `  ${VALID_GUID}  `);

    expect(getAnomalyById).toHaveBeenCalledTimes(1);
    expect(getAnomalyById).toHaveBeenCalledWith(VALID_GUID);
    expect(listPending).toHaveBeenCalledTimes(1);
    expect(navigateSpy).toHaveBeenCalledTimes(1);
    expect(navigateSpy.mock.calls[0]?.[0]).toEqual(['/ai-review', VALID_GUID]);
  });

  it('FR-001 / HC-01: shows "Không tìm thấy khiếm khuyết" on 404 while preserving existing list and not navigating', () => {
    const getAnomalyById = vi.fn().mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 404, statusText: 'Not Found' })),
    );
    const { fixture, toastError, navigateSpy } = setup({ getAnomalyById });
    const host = fixture.nativeElement as HTMLElement;

    expect(host.textContent).toContain('Nứt sứ cách điện');

    typeSearch(fixture, VALID_GUID);

    expect(getAnomalyById).toHaveBeenCalledWith(VALID_GUID);
    expect(toastError).toHaveBeenCalledWith('Không tìm thấy khiếm khuyết');
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Nứt sứ cách điện');
  });

  it('FR-001 / HC-01: surfaces real error on 500 (not "Không tìm thấy khiếm khuyết") and keeps existing list', () => {
    const getAnomalyById = vi.fn().mockReturnValue(
      throwError(
        () =>
          new HttpErrorResponse({
            status: 500,
            statusText: 'Internal Server Error',
            error: { message: 'Lỗi hệ thống nội bộ.' },
          }),
      ),
    );
    const { fixture, toastError, navigateSpy } = setup({ getAnomalyById });
    const host = fixture.nativeElement as HTMLElement;

    typeSearch(fixture, VALID_GUID);

    expect(getAnomalyById).toHaveBeenCalledWith(VALID_GUID);
    expect(toastError).toHaveBeenCalledTimes(1);
    const shownMessage = String(toastError.mock.calls[0]?.[0] ?? '');
    expect(shownMessage).toContain('Lỗi hệ thống nội bộ.');
    expect(shownMessage).not.toContain('Không tìm thấy khiếm khuyết');
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Nứt sứ cách điện');
  });

  it('FR-001 / HC-01: surfaces real permission error on 403 and keeps existing list', () => {
    const getAnomalyById = vi.fn().mockReturnValue(
      throwError(() => new HttpErrorResponse({ status: 403, statusText: 'Forbidden' })),
    );
    const { fixture, toastError, navigateSpy } = setup({ getAnomalyById });
    const host = fixture.nativeElement as HTMLElement;

    typeSearch(fixture, VALID_GUID);

    expect(getAnomalyById).toHaveBeenCalledWith(VALID_GUID);
    expect(toastError).toHaveBeenCalledTimes(1);
    const shownMessage = String(toastError.mock.calls[0]?.[0] ?? '');
    expect(shownMessage).toContain('không có quyền');
    expect(shownMessage).not.toContain('Không tìm thấy khiếm khuyết');
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(host.textContent).toContain('Nứt sứ cách điện');
  });

  it('FR-001: keeps existing list search flow for non-GUID queries without calling getAnomalyById', () => {
    const { fixture, listPending, getAnomalyById, navigateSpy } = setup();

    expect(listPending).toHaveBeenCalledTimes(1);

    typeSearch(fixture, 'SPC_TD_01_002');

    expect(getAnomalyById).not.toHaveBeenCalled();
    expect(navigateSpy).not.toHaveBeenCalled();
    expect(listPending).toHaveBeenCalledTimes(2);
    expect(listPending).toHaveBeenLastCalledWith({
      pageIndex: 1,
      pageSize: 20,
      search: 'SPC_TD_01_002',
    });
  });

  it('FR-002: renders updated placeholder and aria-label on the search input', () => {
    const { fixture } = setup();
    const host = fixture.nativeElement as HTMLElement;
    const input = host.querySelector('input[type="search"]') as HTMLInputElement | null;

    expect(input).not.toBeNull();
    expect(input?.getAttribute('placeholder')).toBe('Tìm theo mã khiếm khuyết, loại, mã cột');
    expect(input?.getAttribute('aria-label')).toBe('Tìm theo mã khiếm khuyết, loại, mã cột');
  });
});
