import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { Auth } from '../../../../core/auth/auth';
import { MaintenanceTicket } from '../../../../models/maintenance.models';
import { Mission } from '../../../../models/missions.models';
import { MaintenanceApi } from '../../../maintenance/data-access/maintenance-api';
import { normalizeMission } from '../../../missions/data-access/missions-api';
import { FIELD_MISSIONS_API } from '../../data-access/field-dashboard';
import { TechnicianHome } from './technician-home';

const ticket = (id: string, status: string, dueDate?: string): MaintenanceTicket => ({
  id,
  ticketCode: `PBT-${id}`,
  anomalyId: 'an-1',
  managerId: 'mgr',
  technicianId: 'u-tech',
  status,
  priority: 'High',
  description: `Thay cách điện ${id}`,
  dueDate,
  createdAt: '2026-10-01T00:00:00Z',
  tower: { id: 't1', towerCode: 'T-101' },
  proofs: [],
});

async function setup(missions: readonly Mission[] = []) {
  const maintenanceApi = {
    mine: vi.fn().mockReturnValue(
      of([
        ticket('open-late', 'Assigned', '2020-01-01T00:00:00Z'),
        ticket('open-ok', 'Assigned', '2099-01-01T00:00:00Z'),
        ticket('doing', 'InProgress'),
        ticket('verify', 'PendingVerification', '2020-01-01T00:00:00Z'),
        ticket('closed', 'Closed'),
        { ...ticket('other-late', 'InProgress', '2020-01-01T00:00:00Z'), technicianId: 'other' },
        { ...ticket('unassigned-late', 'Assigned', '2020-01-01T00:00:00Z'), technicianId: undefined },
      ]),
    ),
  };
  await TestBed.configureTestingModule({
    imports: [TechnicianHome],
    providers: [
      provideRouter([]),
      provideHttpClient(),
      provideHttpClientTesting(),
      { provide: MaintenanceApi, useValue: maintenanceApi },
      { provide: FIELD_MISSIONS_API, useValue: { my: () => of(missions) } },
      { provide: Auth, useValue: { user: signal({ id: 'u-tech', email: 'tech@example.test', fullName: 'Lê Văn Sửa', role: 'MaintenanceTechnician', mustChangePassword: false }) } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(TechnicianHome);
  fixture.detectChanges();
  await fixture.whenStable();
  const el = fixture.nativeElement as HTMLElement;
  const openTab = (id: string): void => {
    const tab = el.querySelector<HTMLButtonElement>('[data-dashboard-view="' + id + '"]');
    expect(tab).not.toBeNull();
    tab?.click();
    fixture.detectChanges();
  };
  return { el, maintenanceApi, openTab };
}

describe('TechnicianHome', () => {
  it('groups my tickets by status and highlights overdue ones', async () => {
    const { el, maintenanceApi, openTab } = await setup();
    expect(maintenanceApi.mine).toHaveBeenCalledTimes(1);
    expect(el.querySelector('h1')?.textContent).toMatch(/kỹ thuật viên/i);

    const rows = () => Array.from(el.querySelectorAll('[role="tabpanel"] tbody tr'));
    const codes = () => rows().map(row => row.querySelector('td')?.textContent?.trim());
    expect(codes()).toEqual(['PBT-open-late']);
    // Cột Ưu tiên và Trạng thái tách riêng; ô trạng thái là ô .status thứ hai.
    expect(rows()[0].querySelectorAll('.status')[1]?.getAttribute('data-tone')).toBe('danger');
    expect(rows()[0].textContent).toContain('Quá hạn');
    expect(rows()[0].querySelector('a.app-btn-action')?.getAttribute('href')).toBe('/maintenance/open-late');

    openTab('repair');
    expect(codes()).toEqual(['PBT-verify', 'PBT-doing']);
    expect(rows().every(row => !row.textContent?.includes('Quá hạn'))).toBe(true);
    expect(el.querySelector('[role="tabpanel"]')?.textContent).toContain('Đang sửa chữa');
    expect(el.querySelector('[role="tabpanel"]')?.textContent).toContain('Chờ nghiệm thu');

    // Bu 2026-12-20: không còn tab chờ xác nhận bay.
    expect(el.querySelector('[data-dashboard-view="awaiting"]')).toBeNull();
  });

  it('does not show unrelated UAV maintenance metrics on the assigned-ticket dashboard', async () => {
    const { el } = await setup();
    expect(el.querySelectorAll('[data-unified-chart]')).toHaveLength(2);
    expect(el.textContent).not.toMatch(/UAV|máy bay không người lái/i);
    expect(el.querySelector('a[href="/drones"]')).toBeNull();
  });
  it('shows my awaiting mission and never shows an Inspector check-in block', async () => {
    const ownMission = normalizeMission({
      id: 'm-tech', title: 'Nhiệm vụ của kỹ thuật viên', status: 'PendingAcceptance',
      team: [{ userId: 'u-tech', assignmentRole: 'Technician', status: 'Active', responseStatus: 'Pending' }],
    });
    const { el } = await setup([ownMission]);
    const link = el.querySelector('.dashboard-context a.primary');
    expect(link?.getAttribute('href')).toBe('/missions/m-tech');
    expect(link?.textContent?.trim()).toBe('Yêu cầu xác nhận');
    expect(el.textContent).not.toContain('Chờ check-in');
  });
});
