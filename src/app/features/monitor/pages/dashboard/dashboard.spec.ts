import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { Dashboard } from './dashboard';

function setup(role: string) {
  TestBed.configureTestingModule({
    imports: [Dashboard],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { user: signal({ id: 'u1', fullName: 'Người dùng', role }) } },
      { provide: FIELD_MISSIONS_API, useValue: { my: () => of([]) } },
    ],
  });
  const fixture = TestBed.createComponent(Dashboard);
  fixture.detectChanges();
  return { el: fixture.nativeElement as HTMLElement, http: TestBed.inject(HttpTestingController) };
}

describe('Dashboard role routing', () => {
  it.each(['Manager', 'SystemAdmin'])('renders the operations dashboard for %s', (role) => {
    const { el, http } = setup(role);
    expect(el.querySelector('app-operations-dashboard')).not.toBeNull();
    expect(el.querySelector('h1')?.textContent).toContain('Tổng quan vận hành');
    expect(el.textContent).not.toContain('tự làm mới');
    expect(el.querySelector('app-inspector-home')).toBeNull();
    http.expectNone((request) => request.url.endsWith('/audit-logs'));
  });

  it.each([
    ['Inspector', 'app-inspector-home'],
    ['Pilot', 'app-inspector-home'],
    ['Analyst', 'app-analyst-home'],
    ['Technician', 'app-technician-home'],
    ['MaintenanceTechnician', 'app-technician-home'],
  ])('shows the personal home for %s without fetching operations KPIs', (role, selector) => {
    const { el, http } = setup(role);
    expect(el.querySelector(selector)).not.toBeNull();
    expect(el.querySelector('app-operations-dashboard')).toBeNull();
    http.expectNone((request) => /\/(projects|pre-mission-assessments|audit-logs)$/.test(request.url));
  });
});
