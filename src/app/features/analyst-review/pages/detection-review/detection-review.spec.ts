import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { Observable, Subject, of } from 'rxjs';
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
        { provide: ActivatedRoute, useValue: { paramMap: of(paramMap), snapshot: { queryParamMap: convertToParamMap({}) } } },
        { provide: Auth, useValue: { user: signal({ role }) } },
        { provide: ActiveLearningGateway, useValue: { enabled: true, statusFor: () => null } },
        {
          provide: AnomalyApi,
          useValue: { getAnomalyById: () => response, listPending: () => of({ items: [] }) },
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
});
