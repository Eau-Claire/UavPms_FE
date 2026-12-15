import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { BehaviorSubject, of, Subject, throwError } from 'rxjs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { environment } from '../../../../../environments/environment';
import { Auth } from '../../../../core/auth/auth';
import { MissionSpan } from '../../../../models/projects.models';
import { AnomalyApi } from '../../data-access/anomaly-api';
import { MissionMediaReviewApi } from '../../data-access/mission-media-review-api';
import { MissionMediaReview } from './mission-media-review';

describe('FE-REQ-249 FR-003: Mission span derivation & manual defect Span dropdown states', () => {
  afterEach(() => {
    TestBed.resetTestingModule();
  });

  it('FR-003: AnomalyApi.getMissionSpans derives mission spans via LinesApi + selectedSpans when mission.spans is empty', () => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const api = TestBed.inject(AnomalyApi);
    const http = TestBed.inject(HttpTestingController);
    const missionId = '11111111-1111-4111-8111-111111111111';

    let result: readonly MissionSpan[] = [];
    api.getMissionSpans(missionId).subscribe((spans) => (result = spans));

    const missionReq = http.expectOne(`${environment.apiBaseUrl}/missions/${missionId}`);
    missionReq.flush({
      data: {
        id: missionId,
        targets: [
          { towerId: 't1', towerCode: 'C1', sequence: 1 },
          { towerId: 't2', towerCode: 'C2', sequence: 2 },
          { towerId: 't3', towerCode: 'C3', sequence: 3 },
        ],
      },
    });

    const towerReq = http.expectOne(`${environment.apiBaseUrl}/towers/t1`);
    towerReq.flush({ data: { id: 't1', transmissionLineId: 'line-1' } });

    const spansReq = http.expectOne(
      `${environment.apiBaseUrl}/spans?transmissionLineId=line-1&includeInactive=true&pageSize=100`,
    );
    spansReq.flush({
      data: {
        items: [
          { id: 's12', spanCode: 'SP-1-2', sequenceOrder: 1, fromTowerId: 't1', fromTowerCode: 'C1', toTowerId: 't2', toTowerCode: 'C2', isActive: true },
          { id: 's23', spanCode: 'SP-2-3', sequenceOrder: 2, fromTowerId: 't2', fromTowerCode: 'C2', toTowerId: 't3', toTowerCode: 'C3', isActive: true },
          { id: 's34', spanCode: 'SP-3-4', sequenceOrder: 3, fromTowerId: 't3', fromTowerCode: 'C3', toTowerId: 't4', toTowerCode: 'C4', isActive: true },
        ],
      },
    });

    expect(result.map((item) => item.spanCode)).toEqual(['SP-1-2', 'SP-2-3']);
    expect(result.map((item) => item.spanId)).toEqual(['s12', 's23']);
    http.verify();
  });

  function setupManualReview(getMissionSpans: () => unknown) {
    const api = {
      list: vi.fn(() =>
        of([
          {
            id: 'img-1',
            kind: 'image',
            fileUrl: '/img-1.jpg',
            aiProcessingStatus: 'Completed',
            reviewStatus: 'Pending',
            detectedCount: 0,
          },
        ]),
      ),
      markClean: vi.fn(() => of(null)),
      capture: vi.fn(() => of(null)),
      createManual: vi.fn(() => of(null)),
      categories: vi.fn(() => of([{ code: 'FOREIGN_OBJECT', name: 'Vật thể lạ' }])),
    };
    TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ missionId: 'm1' }) } } },
        { provide: Auth, useValue: { user: () => ({ role: 'Analyst' }) } },
        { provide: MissionMediaReviewApi, useValue: api },
        {
          provide: AnomalyApi,
          useValue: {
            getMissionTargets: () => of([{ towerId: 't1', towerCode: 'C1' }]),
            getMissionSpans,
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(MissionMediaReview);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const openBtn = Array.from(host.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Tạo khiếm khuyết thủ công',
    );
    openBtn?.click();
    fixture.detectChanges();
    return { fixture, host };
  }

  function selectAssetTypeSpan(host: HTMLElement, fixture: { detectChanges(): void }): HTMLSelectElement {
    const assetType = host.querySelector<HTMLSelectElement>('select[name="assetType"]');
    expect(assetType).not.toBeNull();
    assetType!.value = 'Span';
    assetType!.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    return host.querySelector<HTMLSelectElement>('select[name="assetId"]')!;
  }

  it('FR-003 (HC-03): shows loading state, HTTP retry recovery, and explicit empty-span state in MissionMediaReview', () => {
    // 1. Loading & Async resolution
    const spans$ = new Subject<MissionSpan[]>();
    const pendingSetup = setupManualReview(() => spans$.asObservable());
    let assetSelect = selectAssetTypeSpan(pendingSetup.host, pendingSetup.fixture);
    expect(assetSelect.disabled).toBe(true);
    expect(assetSelect.textContent).toContain('Đang tải khoảng cột…');

    spans$.next([
      { id: 's12', spanId: 's12', spanCode: 'SP-1-2', sequenceOrder: 1, geometry: null },
    ]);
    spans$.complete();
    pendingSetup.fixture.detectChanges();
    assetSelect = pendingSetup.host.querySelector<HTMLSelectElement>('select[name="assetId"]')!;
    expect(assetSelect.disabled).toBe(false);
    expect(assetSelect.textContent).toContain('SP-1-2');
    TestBed.resetTestingModule();

    // 2. HTTP Error + Thử lại recovery without losing form
    const getSpansRetry = vi
      .fn()
      .mockReturnValueOnce(throwError(() => new HttpErrorResponse({ status: 500 })))
      .mockReturnValueOnce(of([{ id: 's12', spanId: 's12', spanCode: 'SP-1-2', sequenceOrder: 1, geometry: null }]));
    const errSetup = setupManualReview(getSpansRetry);
    selectAssetTypeSpan(errSetup.host, errSetup.fixture);
    expect(errSetup.host.querySelector('form')).not.toBeNull();
    expect(errSetup.host.querySelector('[role="alert"]')?.textContent).toBeTruthy();
    const retryBtn = Array.from(errSetup.host.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Thử lại'),
    );
    expect(retryBtn).toBeDefined();
    retryBtn?.click();
    errSetup.fixture.detectChanges();
    expect(getSpansRetry).toHaveBeenCalledTimes(2);
    expect(errSetup.host.querySelector<HTMLSelectElement>('select[name="assetId"]')?.textContent).toContain('SP-1-2');
    TestBed.resetTestingModule();

    // 3. Empty spans -> disabled select + explicit "Nhiệm vụ không có khoảng cột"
    const empty$ = new BehaviorSubject<MissionSpan[]>([]);
    const emptySetup = setupManualReview(() => empty$.asObservable());
    assetSelect = selectAssetTypeSpan(emptySetup.host, emptySetup.fixture);
    expect(assetSelect.disabled).toBe(true);
    expect(assetSelect.textContent).toContain('Nhiệm vụ không có khoảng cột');
    const submitBtn = Array.from(emptySetup.host.querySelectorAll<HTMLButtonElement>('button')).find((b) =>
      b.textContent?.includes('Lưu khiếm khuyết'),
    );
    expect(submitBtn?.disabled).toBe(true);
  });
});
