import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem, AnomalyPage } from '../../data-access/anomaly-api';
import { DetectionList } from './detection-list';

const anomaly = (index: number, isEmergency: boolean): AnomalyItem => ({
  id: 'anom-' + index,
  mediaUrl: 'https://img.local/defect.jpg',
  towerId: 'tw-1',
  towerCode: 'T-01',
  missionCode: 'MS-01',
  missionName: 'Nhiệm vụ',
  categoryName: 'Nứt sứ',
  categoryCode: 'INS_CRACK',
  validationStatus: 'Pending',
  analystNotes: '',
  aiSource: 'YOLOv8',
  analysisRunId: 'run-1',
  executionLocation: 'Cloud',
  supersededById: null,
  createdAt: '2026-12-01T08:00:00Z',
  severity: 1,
  isEmergency,
});

// 125 phát hiện trên 2 trang BE (100 + 25); 7 khẩn cấp nằm rải ở cả hai trang.
const all = Array.from({ length: 125 }, (_, i) => anomaly(i, i % 18 === 0));
const page = (pageIndex: number, pageSize: number): AnomalyPage => {
  const start = (pageIndex - 1) * pageSize;
  return { items: all.slice(start, start + pageSize), totalCount: all.length, pageIndex, pageSize, totalPages: Math.ceil(all.length / pageSize) };
};

describe('DetectionList priority filter (L1)', () => {
  it('counts and pages the whole tab when filtering Khẩn cấp, not just the 20 rows on screen', () => {
    const listPending = vi.fn((params: { pageIndex: number; pageSize: number }) => of(page(params.pageIndex, params.pageSize)));
    TestBed.configureTestingModule({
      imports: [DetectionList],
      providers: [
        provideRouter([]),
        { provide: AnomalyApi, useValue: { listPending, listReviewed: vi.fn(() => of(page(1, 1))), getAnomalyById: vi.fn() } },
        { provide: ActiveLearningGateway, useValue: { enabled: false, isLocalMode: false, statusFor: () => null, learningStatusFor: () => null } },
        { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
      ],
    });
    const fixture = TestBed.createComponent(DetectionList);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const select = Array.from(host.querySelectorAll<HTMLSelectElement>('select')).find((s) =>
      Array.from(s.options).some((o) => o.value === 'emergency'),
    )!;
    select.value = 'emergency';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const emergencyTotal = all.filter((item) => item.isEmergency).length;
    expect(listPending).toHaveBeenCalledWith(expect.objectContaining({ pageIndex: 2, pageSize: 100 }));
    expect(host.querySelectorAll('.detection-card')).toHaveLength(emergencyTotal);
    expect(host.textContent).toContain(String(emergencyTotal));
    expect(host.textContent).not.toContain('125 bản ghi');
  });
});
