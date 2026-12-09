import { signal } from '@angular/core';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideHttpClient } from '@angular/common/http';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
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
import { environment } from '../../../../../environments/environment';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import {
  AnomalyApi,
  AnomalyItem,
  AnomalyTowerAssignment,
  AssignAnomalyAssetRequest,
  normalizeAnomalyItem,
} from '../../data-access/anomaly-api';
import { DetectionReview } from './detection-review';

describe('DetectionReview & AnomalyApi Span + Field Report support (FE-REQ-203)', () => {
  it('AnomalyApi normalizes targetAssetType, spanId, spanCode, severity, description, mediaUrls and sends Span assignment payload', () => {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
    const api = TestBed.inject(AnomalyApi);
    const http = TestBed.inject(HttpTestingController);
    const base = environment.apiBaseUrl;

    const item = normalizeAnomalyItem({
      id: 'fr-1',
      aiSource: 'FieldReport',
      targetAssetType: 'Span',
      spanId: 'sp-1',
      spanCode: 'DZ110:VT01-VT02',
      severity: 'Emergency',
      description: 'Võng dây bất thường giữa khoảng cột.',
      validationStatus: 'Pending',
      mediaUrls: [
        { id: 'm1', url: 'https://minio.local/1.jpg', mediaType: 'image' },
        { id: 'm2', url: 'https://minio.local/2.mp4', mediaType: 'video' },
      ],
    });

    expect(item.targetAssetType).toBe('Span');
    expect(item.spanId).toBe('sp-1');
    expect(item.spanCode).toBe('DZ110:VT01-VT02');
    expect(item.severityLevel).toBe('Emergency');
    expect(item.isEmergency).toBe(true);
    expect(item.description).toBe('Võng dây bất thường giữa khoảng cột.');
    expect(item.isFieldReport).toBe(true);
    expect(item.mediaUrls).toHaveLength(2);
    expect(item.mediaUrls?.[1].mediaType).toBe('video');

    let result: AnomalyTowerAssignment | undefined;
    api
      .assignTower('fr-1', { targetAssetType: 'Span', towerId: null, spanId: 'sp-2' })
      .subscribe((res) => (result = res));

    const req = http.expectOne(`${base}/anomalies/fr-1/tower`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ targetAssetType: 'Span', towerId: null, spanId: 'sp-2' });
    req.flush({
      success: true,
      data: {
        anomalyId: 'fr-1',
        targetAssetType: 'Span',
        towerId: null,
        towerCode: '',
        spanId: 'sp-2',
        spanCode: 'DZ110:VT02-VT03',
        validationStatus: 'Pending',
      },
    });
    expect(result).toMatchObject({
      targetAssetType: 'Span',
      spanId: 'sp-2',
      spanCode: 'DZ110:VT02-VT03',
    });
    http.verify();
  });

  it('DetectionReview reviews a field report without missionCode, displays description + mediaUrls gallery, and assigns Span before Confirmed', () => {
    const fieldReportAnomaly: AnomalyItem = {
      id: 'fr-10',
      mediaUrl: 'https://minio.local/fr-10-a.jpg',
      targetAssetType: 'Tower',
      towerId: null,
      towerCode: null,
      spanId: null,
      spanCode: null,
      missionCode: null,
      missionName: null,
      categoryName: 'Lỗi khác tại hiện trường',
      categoryCode: 'OTHER',
      validationStatus: 'Pending',
      analystNotes: '',
      aiSource: 'FieldReport',
      analysisRunId: null,
      executionLocation: 'Manual',
      supersededById: null,
      createdAt: '2026-12-09T04:00:00Z',
      severity: null,
      severityLevel: 'Emergency',
      isEmergency: true,
      description: 'Cây cao chạm hành lang tuyến giữa khoảng cột VT01-VT02.',
      isFieldReport: true,
      mediaUrls: [
        { id: 'm1', url: 'https://minio.local/fr-10-a.jpg', mediaType: 'image' },
        { id: 'm2', url: 'https://minio.local/fr-10-b.mp4', mediaType: 'video' },
      ],
    };

    const assignTower = vi.fn((_id: string, target: string | AssignAnomalyAssetRequest) => {
      if (typeof target === 'string') {
        return of({ anomalyId: 'fr-10', towerId: target, towerCode: 'VT01', validationStatus: 'Pending' });
      }
      return of({
        anomalyId: 'fr-10',
        targetAssetType: target.targetAssetType,
        towerId: target.towerId ?? null,
        towerCode: '',
        spanId: target.spanId ?? null,
        spanCode: 'DZ110:VT01-VT02',
        validationStatus: 'Pending',
      });
    });

    const validate = vi.fn().mockReturnValue(of(undefined));

    TestBed.configureTestingModule({
      imports: [DetectionReview],
      providers: [
        provideRouter([]),
        provideNzIcons([AimOutline, DownOutline, EnvironmentOutline, LoadingOutline, SearchOutline, WarningOutline]),
        {
          provide: ActivatedRoute,
          useValue: {
            paramMap: of(convertToParamMap({ id: 'fr-10' })),
            snapshot: { queryParamMap: convertToParamMap({}) },
          },
        },
        { provide: Auth, useValue: { user: signal({ role: 'Analyst' }) } },
        { provide: ActiveLearningGateway, useValue: { enabled: false, statusFor: () => null } },
        { provide: ToastService, useValue: { error: vi.fn(), success: vi.fn(), warning: vi.fn(), info: vi.fn() } },
        {
          provide: AnomalyApi,
          useValue: {
            getAnomalyById: () => of(fieldReportAnomaly),
            listPending: () => of({ items: [] }),
            getMissionTargets: () => of([]),
            getMissionSpans: () => of([]),
            searchTowers: () => of([{ id: 'tw-1', regionId: 'r-1', towerCode: 'VT01', latitude: 10.7, longitude: 106.7 }]),
            searchSpans: () =>
              of([
                {
                  id: 'sp-1',
                  transmissionLineId: 'l-1',
                  transmissionLineCode: 'DZ110',
                  regionId: 'r-1',
                  fromTowerId: 'tw-1',
                  fromTowerCode: 'VT01',
                  toTowerId: 'tw-2',
                  toTowerCode: 'VT02',
                  spanCode: 'DZ110:VT01-VT02',
                  sequenceOrder: 1,
                  geometry: null,
                  lengthMeters: 250,
                  isActive: true,
                  createdAt: null,
                },
              ]),
            assignTower,
            validate,
          },
        },
      ],
    });

    const fixture = TestBed.createComponent(DetectionReview);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const text = (el: Element | null | undefined) => (el?.textContent ?? '').replace(/\s+/g, ' ').trim();

    expect(text(host)).toContain('Cây cao chạm hành lang tuyến giữa khoảng cột VT01-VT02.');
    expect(host.querySelectorAll('.media-gallery-thumb')).toHaveLength(2);
    expect(host.querySelector('.review-actions-panel textarea')).not.toBeNull();

    // Switch media gallery thumbnail to video item
    const thumbs = Array.from(host.querySelectorAll<HTMLButtonElement>('.media-gallery-thumb'));
    thumbs[1].click();
    fixture.detectChanges();
    expect(host.querySelector('video')).not.toBeNull();

    // Switch asset anchor mode to Span inside AnomalyTowerAssignmentPanel
    const spanToggle = host.querySelector<HTMLButtonElement>('[data-asset-type="Span"]')!;
    expect(spanToggle).toBeDefined();
    spanToggle.click();
    fixture.detectChanges();

    host.querySelector<HTMLButtonElement>('#tower-mission-select-trigger')!.click();
    fixture.detectChanges();
    const options = host.querySelectorAll<HTMLButtonElement>('.tower-dropdown-option');
    expect(options.length).toBeGreaterThan(0);
    expect(text(options[0])).toContain('DZ110:VT01-VT02');
    options[0].click();
    fixture.detectChanges();

    expect(assignTower).toHaveBeenCalledWith('fr-10', {
      targetAssetType: 'Span',
      towerId: null,
      spanId: 'sp-1',
    });
    expect(text(host)).toContain('DZ110:VT01-VT02');

    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const confirmBtn = Array.from(host.querySelectorAll<HTMLButtonElement>('.review-actions-panel button')).find(
      (b) => text(b) === 'Xác nhận',
    )!;
    confirmBtn.click();
    fixture.detectChanges();

    const modalConfirm = host.querySelector<HTMLButtonElement>('.confirm-modal-card .app-btn-primary')!;
    modalConfirm.click();
    expect(validate).toHaveBeenCalledWith('fr-10', expect.objectContaining({ status: 'Confirmed' }));
  });
});
