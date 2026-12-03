import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem, AnomalyPage } from '../../data-access/anomaly-api';
import { DetectionList } from './detection-list';

const baseItem = (overrides: Partial<AnomalyItem> = {}): AnomalyItem => ({
  id: 'anom-1',
  mediaUrl: 'https://img.local/defect-1.jpg',
  towerId: 'tw-1',
  towerCode: 'T-01',
  missionCode: 'ms-1',
  missionName: 'Tuần tra 01',
  categoryName: 'Nứt sứ cách điện',
  categoryCode: 'INS_CRACK',
  validationStatus: 'Pending',
  analystNotes: '',
  aiSource: 'YOLOv8',
  analysisRunId: 'run-1',
  executionLocation: 'Cloud',
  supersededById: null,
  createdAt: '2026-11-01T08:00:00Z',
  severity: 3,
  isEmergency: false,
  ...overrides,
});

describe('DetectionList', () => {
  const setup = (items: readonly AnomalyItem[]) => {
    const page: AnomalyPage = {
      items,
      totalCount: items.length,
      pageIndex: 1,
      pageSize: 15,
      totalPages: 1,
    };

    TestBed.configureTestingModule({
      imports: [DetectionList],
      providers: [
        provideRouter([]),
        {
          provide: AnomalyApi,
          useValue: {
            listPending: vi.fn().mockReturnValue(of(page)),
            listReviewed: vi.fn().mockReturnValue(of(page)),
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
            error: vi.fn(),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(DetectionList);
    fixture.detectChanges();
    return fixture;
  };

  it('converts pixel boundingBox to percentages using image naturalWidth and naturalHeight after load', () => {
    const fixture = setup([
      baseItem({
        id: 'anom-pixel',
        boundingBox: { x: 225.8, y: 256, width: 451.6, height: 512, isNormalized: false },
      }),
    ]);

    const host = fixture.nativeElement as HTMLElement;
    // Chưa load ảnh gốc nên chưa đủ thông tin kích thước thực để quy đổi pixel -> %.
    expect(host.querySelector('.card-bbox-overlay')).toBeNull();

    const img = host.querySelector('.card-media-frame img') as HTMLImageElement | null;
    expect(img).not.toBeNull();

    Object.defineProperty(img!, 'naturalWidth', { configurable: true, value: 1129 });
    Object.defineProperty(img!, 'naturalHeight', { configurable: true, value: 1280 });
    img!.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    const overlay = host.querySelector('.card-bbox-overlay') as HTMLElement | null;
    expect(overlay).not.toBeNull();
    expect(overlay!.style.left).toBe('20%');
    expect(overlay!.style.top).toBe('20%');
    expect(overlay!.style.width).toBe('40%');
    expect(overlay!.style.height).toBe('40%');
  });

  it('does not render a fallback bounding box overlay when boundingBox is null', () => {
    const fixture = setup([
      baseItem({
        id: 'anom-nobox',
        boundingBox: null as unknown as AnomalyItem['boundingBox'],
      }),
    ]);

    const host = fixture.nativeElement as HTMLElement;
    const img = host.querySelector('.card-media-frame img') as HTMLImageElement | null;
    expect(img).not.toBeNull();

    Object.defineProperty(img!, 'naturalWidth', { configurable: true, value: 1129 });
    Object.defineProperty(img!, 'naturalHeight', { configurable: true, value: 1280 });
    img!.dispatchEvent(new Event('load'));
    fixture.detectChanges();

    expect(host.querySelector('.card-bbox-overlay')).toBeNull();
  });
});
