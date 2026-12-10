import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { DroneManagementApi } from '../../../drones/data-access/drone-management-api';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { TechnicianHome } from './technician-home';

const hour = 3_600_000;
const now = Date.parse('2026-12-10T00:00:00Z');
const at = (offset: number) => new Date(now + offset * hour).toISOString();
const ticket = (id: string, status: string, fields: Partial<MaintenanceTicket> = {}): MaintenanceTicket => ({
  id, status, ticketCode: id, anomalyId: id, managerId: 'mgr', technicianId: 'me',
  priority: 'High', description: '', createdAt: at(-24), proofs: [], ...fields,
});

const rows = [
  ticket('not-assigned', 'Open', { technicianId: undefined, priority: 'Emergency', dueDate: at(-2) }),
  ticket('other-user', 'Assigned', { technicianId: 'other', priority: 'Emergency', dueDate: at(-10) }),
  ticket('emergency', 'Assigned', { priority: 'Emergency', dueDate: at(48) }),
  ticket('late', 'InProgress', { dueDate: at(-1), createdAt: at(-72) }),
  ticket('due-now', 'Assigned', { dueDate: at(0), createdAt: at(-168) }),
  ticket('under-review', 'PendingVerification', { dueDate: at(-5), createdAt: at(-169) }),
  ticket('beyond-window', 'Assigned', { dueDate: new Date(now + 48 * hour + 1).toISOString() }),
  ticket('closed', 'Closed', { createdAt: at(-48), resolvedAt: at(-24) }),
  ticket('invalid-closed', 'Closed'),
  ticket('cancelled', 'Cancelled', { priority: 'Emergency', resolvedAt: at(0) }),
];

async function setup(fail = false) {
  const clock = vi.spyOn(Date, 'now').mockReturnValue(now);
  try {
    await TestBed.configureTestingModule({
      imports: [TechnicianHome],
      providers: [
        provideRouter([]),
        { provide: MaintenanceApi, useValue: { mine: () => fail ? throwError(() => ({ status: 403 })) : of(rows) } },
        { provide: DroneManagementApi, useValue: { getDrones: () => of([]) } },
        { provide: FIELD_MISSIONS_API, useValue: { my: () => of([]) } },
        { provide: Auth, useValue: { user: signal({ id: 'me', fullName: 'Kỹ thuật', role: 'Technician' }) } },
      ],
    }).compileComponents();
    const fixture = TestBed.createComponent(TechnicianHome);
    fixture.detectChanges();
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    return { el, metric: (key: string) => el.querySelector(`[data-unified-kpi="${key}"]`)?.textContent };
  } finally {
    clock.mockRestore();
  }
}

describe('FE-REQ-218 Technician dashboard', () => {
  it('keeps only assigned tickets, ranks due items and respects exact SLA boundaries', async () => {
    const { el, metric } = await setup();
    expect(el.querySelector('[data-dashboard-view="urgent"]')?.textContent).toContain('(2)');
    expect(metric('overdue')).toMatch(/1/);
    expect(metric('due-soon')).toMatch(/2/);
    expect(metric('verification')).toMatch(/1/);
    const bars = [...el.querySelectorAll('[data-unified-chart] [data-bar]')];
    expect(bars.slice(0, 4).map((bar) => bar.querySelector('.chart-value')?.textContent?.trim())).toEqual(['1', '2', '1', '0']);
    const queue = el.querySelector('[role="tabpanel"]');
    expect([...queue?.querySelectorAll('a[href^="/maintenance/"]') ?? []].map((link) => link.getAttribute('href'))).toEqual([
      '/maintenance/emergency', '/maintenance/late',
    ]);
  });

  it('does not turn failure to load tickets into zero', async () => {
    const { el, metric } = await setup(true);
    expect(metric('overdue')).toContain('—');
    expect(metric('verification')).toContain('—');
    expect(el.textContent).toContain('Thử lại');
  });
});
