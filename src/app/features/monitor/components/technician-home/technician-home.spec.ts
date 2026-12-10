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
      { provide: Auth, useValue: { user: signal({ id: 'u-tech', email: 'tech@evn.vn', fullName: 'Lê Văn Sửa', role: 'MaintenanceTechnician', mustChangePassword: false }) } },
    ],
  }).compileComponents();
  const fixture = TestBed.createComponent(TechnicianHome);
  fixture.detectChanges();
  await fixture.whenStable();
  return { el: fixture.nativeElement as HTMLElement, maintenanceApi };
}

describe('TechnicianHome', () => {
  it('groups my tickets by status and highlights overdue ones', async () => {
    const { el, maintenanceApi } = await setup();
    expect(maintenanceApi.mine).toHaveBeenCalledTimes(1);
    expect(el.textContent).toContain('Kỹ thuật viên');

    const queue = el.querySelector('[aria-labelledby="technician-queue-title"]') as HTMLElement;
    const openItems = Array.from(queue.querySelectorAll('tr.item'));
    expect(openItems.map((row) => row.querySelector('.code')?.textContent?.trim())).toEqual([
      'PBT-open-late', 'PBT-verify', 'PBT-open-ok', 'PBT-doing',
    ]);
    expect(openItems[0].classList.contains('is-overdue')).toBe(true);
    expect(openItems[0].textContent).toContain('Quá hạn');
    expect(openItems[1].classList.contains('is-overdue')).toBe(false);
    expect(openItems[0].querySelector('a.action-link')?.getAttribute('href')).toBe('/maintenance/open-late');
    expect(queue.textContent).toContain('Đang sửa chữa');
    expect(queue.textContent).toContain('Chờ nghiệm thu');
    expect(el.textContent).not.toContain('PBT-closed');
    expect(el.querySelector('[aria-label="Chờ tôi xác nhận"]')).toBeNull();
  });

  it('does not show unrelated UAV maintenance metrics on the assigned-ticket dashboard', async () => {
    const { el } = await setup();
    expect(el.querySelector('[aria-labelledby="drone-attention-title"]')).toBeNull();
    expect(el.querySelector('a[href="/drones"]')).toBeNull();
  });
  it('shows my awaiting mission and never shows an Inspector check-in block', async () => {
    const ownMission = normalizeMission({
      id: 'm-tech', title: 'Nhiệm vụ của kỹ thuật viên', status: 'PendingAcceptance',
      team: [{ userId: 'u-tech', assignmentRole: 'Technician', status: 'Active', responseStatus: 'Pending' }],
    });
    const { el } = await setup([ownMission]);
    const link = el.querySelector('[aria-label="Chờ tôi xác nhận"] a');
    expect(link?.getAttribute('href')).toBe('/missions/m-tech');
    expect(link?.textContent).toBe('Xem và xác nhận');
    expect(el.textContent).not.toContain('Chờ check-in');
  });
});
