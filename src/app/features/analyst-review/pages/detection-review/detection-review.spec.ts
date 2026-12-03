import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter, Router } from '@angular/router';
import {
  AimOutline,
  EnvironmentOutline,
  LoadingOutline,
  SearchOutline,
  WarningOutline,
} from '@ant-design/icons-angular/icons';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import { Observable, Subject, of } from 'rxjs';
import { vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ActiveLearningGateway } from '../../active-learning/active-learning-gateway';
import { AnomalyApi, AnomalyItem, normalizeAnomalyItem } from '../../data-access/anomaly-api';
import { DetectionReview } from './detection-review';

describe('DetectionReview', () => {
  const setup = (response: Observable<AnomalyItem | null>, role: string) => {
    const paramMap = convertToParamMap({ id: 'anomaly-1' });
    TestBed.configureTestingModule({
      imports: [DetectionReview],
      providers: [
        provideRouter([]),
        provideNzIcons([AimOutline, EnvironmentOutline, LoadingOutline, SearchOutline, WarningOutline]),
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: Auth, useValue: { user: signal({ role }) } },
        { provide: ActiveLearningGateway, useValue: { enabled: true, statusFor: () => null } },
        {
          provide: AnomalyApi,
          useValue: {
            getAnomalyById: () => response,
            listPending: () => of({ items: [] }),
            validate: () => of(undefined),
            getTowerSuggestions: () => of({ source: 'Anomaly', items: [] }),
            searchTowers: () => of([]),
            assignTower: () => of({ anomalyId: 'anomaly-1', towerId: 'tower-1', towerCode: 'COT-01' }),
          },
        },
      ],
    });
    const fixture = TestBed.createComponent(DetectionReview);
    fixture.detectChanges();
    return fixture;
  };

  const item = (validationStatus: string, missionCode: string | null = 'mission-1') =>
    normalizeAnomalyItem({ id: 'anomaly-1', categoryName: 'Sứ nứt', missionCode, validationStatus });

  const render = (status: string, role = 'Analyst', missionCode: string | null = 'mission-1'): HTMLElement =>
    setup(of(item(status, missionCode)), role).nativeElement;

  it.each(['Confirmed', 'Rejected'])('renders %s as read-only', (status) => {
    const host = render(status);
    expect(host.querySelector('.reviewed-status-text')).toBeTruthy();
    expect(host.querySelector('.review-actions-panel textarea')).toBeNull();
    expect(host.querySelector('.review-actions-panel button')).toBeNull();
    expect(host.textContent).not.toContain('Thẩm định lại');
    expect(host.textContent).not.toContain('Sửa nhãn');
  });

  it('still offers the first review for a pending result in a mission', () => {
    expect(render('Pending').querySelector('.review-actions-panel textarea')).toBeTruthy();
  });

  it('does not offer to review a pending result without a mission', () => {
    expect(render('Pending', 'Analyst', null).querySelector('.review-actions-panel textarea')).toBeNull();
  });

  it('waits for the server when the navigation snapshot still says Pending', () => {
    const previousState: unknown = history.state;
    const response = new Subject<AnomalyItem>();
    history.replaceState({ anomaly: item('Pending') }, '');
    try {
      const fixture = setup(response, 'Analyst');
      const host = fixture.nativeElement as HTMLElement;
      expect(host.querySelector('.review-loading-card')).toBeTruthy();
      expect(host.querySelector('.review-actions-panel textarea')).toBeNull();

      response.next(item('Rejected'));
      response.complete();
      fixture.detectChanges();
      expect(host.querySelector('.reviewed-status-text')).toBeTruthy();
      expect(host.querySelector('.review-actions-panel textarea')).toBeNull();
    } finally {
      history.replaceState(previousState, '');
    }
  });

  it('strips legacy English bracket prefixes from displayed analystNotes', () => {
    const legacy = normalizeAnomalyItem({
      id: 'anomaly-1',
      categoryName: 'Bát cách điện vỡ',
      missionCode: 'mission-1',
      validationStatus: 'Rejected',
      analystNotes: '[False Positive] Bác bỏ nhận diện AI.',
    });
    const host = setup(of(legacy), 'Analyst').nativeElement as HTMLElement;
    const notesText = host.querySelector('.notes-body-text')?.textContent?.trim();
    expect(notesText).toBe('Bác bỏ nhận diện AI.');
    expect(notesText).not.toContain('[False Positive]');
  });

  it('sends clean default Vietnamese reject note without [False Positive] prefix', () => {
    const fixture = setup(of(item('Pending')), 'Analyst');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const validateSpy = vi.spyOn(TestBed.inject(AnomalyApi), 'validate').mockReturnValue(of(undefined));
    const component = fixture.componentInstance as unknown as {
      openRejectModal(): void;
      confirmReject(): void;
    };

    component.openRejectModal();
    fixture.detectChanges();
    component.confirmReject();

    expect(validateSpy).toHaveBeenCalledWith('anomaly-1', {
      status: 'Rejected',
      analystNotes: 'Bác bỏ nhận diện AI.',
    });
  });

  it('sends custom reject detail verbatim without bracket prefixes', () => {
    const fixture = setup(of(item('Pending')), 'Analyst');
    vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const validateSpy = vi.spyOn(TestBed.inject(AnomalyApi), 'validate').mockReturnValue(of(undefined));
    const component = fixture.componentInstance as unknown as {
      openRejectModal(): void;
      rejectDetailNotes: { set(v: string): void };
      confirmReject(): void;
    };

    component.openRejectModal();
    component.rejectDetailNotes.set('Bóng đổ từ xà cột.');
    component.confirmReject();

    expect(validateSpy).toHaveBeenCalledWith('anomaly-1', {
      status: 'Rejected',
      analystNotes: 'Bóng đổ từ xà cột.',
    });
  });

  it('renders manual tower assignment panel for Pending anomaly without a tower so analyst can update it', () => {
    const host = setup(of(item('Pending')), 'Analyst').nativeElement as HTMLElement;
    const panel = host.querySelector('app-anomaly-tower-assignment');
    expect(panel).not.toBeNull();
    expect(panel?.textContent).toContain('Chưa gắn cột điện');
  });
});
