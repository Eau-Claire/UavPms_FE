import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { ToastService } from '../../../../core/toast/toast.service';
import { AssessmentPage } from '../../../../models/pre-mission.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { PreMissionApi } from '../../data-access/pre-mission-api';
import { AssessmentList } from './assessment-list';

interface TestPrincipal {
  readonly role?: string;
  readonly roles?: readonly string[];
}

describe('AssessmentList', () => {
  const emptyPage: AssessmentPage = {
    items: [],
    page: 1,
    pageSize: 10,
    totalCount: 0,
    totalPages: 1,
    totalKnown: true,
  };

  const setup = (principal: TestPrincipal): ComponentFixture<AssessmentList> => {
    const api = {
      getRegions: vi.fn(() => of([])),
      list: vi.fn(() => of(emptyPage)),
    };
    const realtime = {
      assessmentEvents$: new Subject(),
      connect: vi.fn(),
      joinAssessmentsList: vi.fn(),
      leaveAssessmentsList: vi.fn(),
    };

    TestBed.configureTestingModule({
      imports: [AssessmentList],
      providers: [
        provideRouter([]),
        { provide: Auth, useValue: { user: signal(principal) } },
        { provide: PreMissionApi, useValue: api },
        { provide: NotificationsRealtime, useValue: realtime },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), suppressTag: vi.fn(), action: vi.fn() } },
      ],
    });

    const fixture = TestBed.createComponent(AssessmentList);
    fixture.detectChanges();
    return fixture;
  };

  it.each([
    { label: 'Admin', principal: { role: 'Admin' } },
    { label: 'uppercase Admin', principal: { role: 'ADMIN' } },
    { label: 'SystemAdmin', principal: { role: 'SystemAdmin' } },
    { label: 'uppercase SystemAdmin', principal: { role: 'SYSTEM_ADMIN' } },
    { label: 'lowercase SystemAdmin', principal: { role: 'systemadmin' } },
    { label: 'Manager', principal: { role: 'Manager' } },
    { label: 'multi-role Manager', principal: { role: 'Inspector', roles: ['Inspector', 'Manager'] } },
    { label: 'multi-role Admin', principal: { role: 'Admin', roles: ['Inspector', 'Analyst'] } },
    { label: 'multi-role uppercase Admin', principal: { role: 'ADMIN', roles: ['Inspector'] } },
    { label: 'multi-role SystemAdmin', principal: { role: 'SystemAdmin', roles: ['Analyst'] } },
    { label: 'multi-role uppercase SystemAdmin', principal: { role: 'SYSTEM_ADMIN', roles: ['Inspector'] } },
    { label: 'multi-role lowercase SystemAdmin', principal: { role: 'systemadmin', roles: ['Analyst'] } },
  ])('shows the create action for $label', ({ principal }) => {
    const fixture = setup(principal);
    const element = fixture.nativeElement as HTMLElement;
    const createLink = element.querySelector<HTMLAnchorElement>(
      'a[href="/pre-mission/new"]',
    );

    expect(createLink?.textContent?.trim()).toBe('Tạo đánh giá tiền nhiệm vụ');
  });

  it.each(['Inspector', 'Analyst', 'Technician'])(
    'hides the create action for the %s role',
    (role) => {
      const fixture = setup({ role });
      const element = fixture.nativeElement as HTMLElement;

      expect(element.querySelector('a[href="/pre-mission/new"]')).toBeNull();
    },
  );
});
