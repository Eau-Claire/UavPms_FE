import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import {
  AimOutline,
  DownOutline,
  EnvironmentOutline,
  LoadingOutline,
  SearchOutline,
  WarningOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem, AnomalyPage, normalizeAnomalyItem } from '../../data-access/anomaly-api';
import { DetectionReview } from '../detection-review/detection-review';
import { DetectionList } from './detection-list';

const baseItem = (overrides: Partial<AnomalyItem> = {}): AnomalyItem => ({
  id: 'anom-257-1',
  mediaUrl: 'https://img.local/defect-1.jpg',
  targetAssetType: null,
  towerId: null,
  towerCode: null,
  spanId: null,
  spanCode: null,
  missionCode: 'ms-1',
  missionName: 'Tuần tra 01',
  categoryName: 'Đứt sợi dây dẫn',
  categoryCode: 'WIRE_BREAK',
  validationStatus: 'Pending',
  analystNotes: '',
  aiSource: 'YOLOv8',
  analysisRunId: 'run-1',
  executionLocation: 'Cloud',
  supersededById: null,
  createdAt: '2026-12-19T08:00:00Z',
  severity: 5,
  isEmergency: true,
  ...overrides,
});

describe('FE-REQ-257/a (FR-001 + FR-002)', () => {
  it('FR-001: normalizeAnomalyItem reads nested span.spanCode without inventing missing codes', () => {
    const withNested = normalizeAnomalyItem({
      id: 'a-nested',
      categoryName: 'Đứt sợi dây dẫn',
      validationStatus: 'Pending',
      targetAssetType: 'Span',
      span: { id: 'sp-1', spanCode: 'LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001' },
    });
    expect(withNested.spanId).toBe('sp-1');
    expect(withNested.spanCode).toBe('LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001');

    const withIdOnly = normalizeAnomalyItem({
      id: 'a-id-only',
      categoryName: 'Đứt sợi dây dẫn',
      validationStatus: 'Pending',
      targetAssetType: 'Span',
      spanId: 'sp-2',
    });
    expect(withIdOnly.spanId).toBe('sp-2');
    expect(withIdOnly.spanCode).toBeNull();
  });

  it('FR-001: DetectionList renders asset label and code via resolveDetectionAsset', () => {
    const items: readonly AnomalyItem[] = [
      baseItem({
        id: 'anom-span',
        targetAssetType: 'Span',
        spanId: 'sp-1',
        spanCode: 'LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001',
      }),
      baseItem({
        id: 'anom-tower',
        targetAssetType: 'Tower',
        towerId: 'tw-1',
        towerCode: 'T-01',
        createdAt: '2026-12-19T07:00:00Z',
      }),
      baseItem({
        id: 'anom-none',
        createdAt: '2026-12-19T06:00:00Z',
      }),
    ];
    const page: AnomalyPage = {
      items,
      totalCount: items.length,
      pageIndex: 1,
      pageSize: 20,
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
          useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() },
        },
      ],
    });

    const fixture = TestBed.createComponent(DetectionList);
    fixture.detectChanges();
    const cards = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('.detection-card'));
    expect(cards).toHaveLength(3);

    const normalize = (el: Element | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();
    expect(normalize(cards[0])).toContain('Khoảng cột: LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001');
    expect(normalize(cards[1])).toContain('Cột điện: T-01');
    expect(normalize(cards[2])).toContain('Tài sản: —');
  });

  it('FR-002: DetectionReview moves defect title, status and emergency to header and removes duplicate + trailing colons', () => {
    const anomaly = baseItem({
      id: 'anom-hdr-1',
      categoryName: 'Đứt sợi dây dẫn',
      validationStatus: 'Pending',
      isEmergency: true,
      targetAssetType: 'Span',
      spanId: 'sp-1',
      spanCode: 'LN-HCM-TDUC-KCC:SPC_TD_01_002-SPC_TD_01_001',
    });

    TestBed.configureTestingModule({
      imports: [DetectionReview],
      providers: [
        provideRouter([]),
        provideNzIcons([AimOutline, DownOutline, EnvironmentOutline, LoadingOutline, SearchOutline, WarningOutline]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'anom-hdr-1' })),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        { provide: Auth, useValue: { user: signal({ role: 'Analyst' }) } },
        { provide: ActiveLearningGateway, useValue: { enabled: false, statusFor: () => null } },
        { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } },
        {
          provide: AnomalyApi,
          useValue: {
            getAnomalyById: () => of(anomaly),
            listPending: () => of({ items: [] }),
            getMissionTargets: () => of([]),
            getMissionSpans: () => of([]),
            getAnalysisRun: () => of(null),
            validate: () => of(undefined),
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(DetectionReview);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const normalize = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

    const header = host.querySelector('header.page-header');
    expect(normalize(header?.querySelector('h1'))).toBe('Đứt sợi dây dẫn');
    expect(normalize(header)).toContain('Chờ thẩm định');
    expect(normalize(header)).toContain('Khẩn cấp');

    const infoCard = host.querySelector('.review-info-card');
    expect(infoCard?.querySelector('.defect-hero')).toBeNull();
    const firstLabel = normalize(infoCard?.querySelector('.detail-property-list .prop-label'));
    expect(firstLabel).toBe('Mã sự cố');

    const labels = Array.from(infoCard?.querySelectorAll('.detail-property-list .prop-label') ?? []).map((el) =>
      normalize(el),
    );
    expect(labels.length).toBeGreaterThan(0);
    for (const label of labels) {
      expect(label.endsWith(':')).toBe(false);
    }
  });
});
