import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { OperationsDashboard } from './operations-dashboard';

function setup(role: string) {
  TestBed.configureTestingModule({
    imports: [OperationsDashboard],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: Auth, useValue: { user: signal({ id: 'owner', role }) } },
    ],
  });
  const fixture = TestBed.createComponent(OperationsDashboard);
  fixture.detectChanges();
  return { fixture, http: TestBed.inject(HttpTestingController), host: fixture.nativeElement as HTMLElement };
}

describe('FE-REQ-218 operations dashboard', () => {
  it('does not request audit data until an administrator chooses the audit tab', () => {
    const { fixture, http, host } = setup('SystemAdmin');
    http.expectNone((request) => request.url.endsWith('/audit-logs'));
    const tab = host.querySelector<HTMLButtonElement>('[data-dashboard-view="audit"]');
    expect(tab).not.toBeNull();
    tab?.click();
    fixture.detectChanges();
    const request = http.expectOne((req) => req.url.endsWith('/audit-logs'));
    expect(request.request.method).toBe('GET');
    expect(request.request.params.has('regionId')).toBe(false);
    request.flush({ success: true, data: { items: [], totalPages: 1 } });
  });

  it('intersects active operational areas with the manager’s direct scope', () => {
    const { fixture, http, host } = setup('Manager');
    http.expectOne((r) => r.url.endsWith('/regions')).flush({
      success: true,
      data: {
        items: [
          { id: 'a', type: 'Ward', name: 'Phường A', isActive: true },
          { id: 'b', type: 'Ward', name: 'Phường B', isActive: true },
          { id: 'c', type: 'Province', name: 'Tỉnh C', isActive: true },
        ],
        pagination: { page: 1, totalPages: 1, totalCount: 3 },
      },
    });
    http.expectOne((r) => r.url.endsWith('/users/owner/geographic-scopes')).flush({
      success: true,
      data: { regions: [{ regionId: 'a' }, { regionId: 'c' }] },
    });
    fixture.detectChanges();
    expect(host.querySelector('[data-dashboard-region]')?.textContent).toContain('Phường A');
    expect(host.querySelector('[data-dashboard-region]')?.textContent).not.toContain('Phường B');
    expect(host.querySelector('[data-dashboard-region]')?.textContent).not.toContain('Tỉnh C');
    expect(host.querySelector('[data-dashboard-view="audit"]')).toBeNull();
    http.expectNone((request) => request.url.endsWith('/audit-logs'));
  });

  it('weights inspection progress using all project pages and excludes drafts', () => {
    const { fixture, http, host } = setup('SystemAdmin');
    http.expectOne((r) => r.url.endsWith('/regions')).flush({ success: true, data: {
      items: [{ id: 'a', type: 'Ward', name: 'Phường A', isActive: true }],
      pagination: { page: 1, totalPages: 1, totalCount: 1 },
    } });
    http.expectOne((r) => r.url.endsWith('/projects') && r.params.get('page') === '1').flush({
      success: true,
      data: {
        items: [
          { id: 'p1', status: 'Active', regionId: 'a', towerCount: 10, completedMissionCount: 1, eligibleMissionCount: 10 },
          { id: 'p0', status: 'Draft', regionId: 'a', towerCount: 100, completedMissionCount: 0, eligibleMissionCount: 100 },
        ],
        pagination: { page: 1, totalPages: 2, totalCount: 3 },
      },
    });
    http.expectOne((r) => r.url.endsWith('/projects') && r.params.get('page') === '2').flush({
      success: true,
      data: {
        items: [{ id: 'p2', status: 'Active', regionId: 'a', towerCount: 90, completedMissionCount: 90, eligibleMissionCount: 90 }],
        pagination: { page: 2, totalPages: 2, totalCount: 3 },
      },
    });
    fixture.detectChanges();
    expect(host.querySelector('[data-unified-chart="progress"]')?.textContent).toContain('91%');
  });

  it('keeps a source failure visible instead of showing fabricated project progress', () => {
    const { fixture, http, host } = setup('SystemAdmin');
    http.expectOne((r) => r.url.endsWith('/regions')).flush({ success: true, data: {
      items: [{ id: 'a', type: 'Ward', name: 'Phường A', isActive: true }],
      pagination: { page: 1, totalPages: 1, totalCount: 1 },
    } });
    http.expectOne((r) => r.url.endsWith('/projects')).flush({ message: 'Không thể đọc đợt kiểm tra.' }, {
      status: 500, statusText: 'Server Error',
    });
    fixture.detectChanges();
    const card = host.querySelector('[data-unified-chart="progress"]');
    expect(card?.textContent).toContain('—');
    expect(host.querySelector('[role="alert"] button')?.textContent).toContain('Thử lại');
  });
});

