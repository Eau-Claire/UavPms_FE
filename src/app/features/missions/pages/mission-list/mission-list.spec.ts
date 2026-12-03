import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Subject, of } from 'rxjs';
import { provideNzIcons } from 'ng-zorro-antd/icon';
import {
  AppstoreOutline,
  EyeOutline,
  FileTextOutline,
  FilterOutline,
  LeftOutline,
  PlusOutline,
  RedoOutline,
  ReloadOutline,
  RightOutline,
  SearchOutline,
  ThunderboltOutline,
  UserOutline,
} from '@ant-design/icons-angular/icons';
import { Auth } from '../../../../core/auth/auth';
import { RegionsApi } from '../../../../core/services/regions-api';
import { AuthUser, UserRole } from '../../../../models/auth.models';
import { Mission } from '../../../../models/missions.models';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MissionsApi } from '../../data-access/missions-api';
import { MissionList } from './mission-list';

const pendingMission = {
  id: 'm1',
  missionCode: 'MS-001',
  title: 'Tuyến A',
  routeData: '',
  regionName: 'Khu vực Hải Phòng',
  assignedToUserId: '',
  assignedToUsername: '',
  droneCode: '',
  status: 'PendingAcceptance',
  description: '',
  managerId: 'mgr',
  managerUsername: '',
  createdAt: '2026-10-01T00:00:00Z',
  updatedAt: null,
  targets: [],
  priority: 'NORMAL',
  team: [{ id: 'a1', userId: 'u-me', userName: 'Me', assignmentRole: 'INSPECTOR', status: 'Active', responseStatus: 'PENDING' }],
} as unknown as Mission;

describe('MissionList', () => {
  let fixture: ComponentFixture<MissionList>;
  let api: { list: ReturnType<typeof vi.fn>; my: ReturnType<typeof vi.fn> };

  const setup = (role: string) => {
    const user: AuthUser = { id: 'u-me', email: 'me@example.test', fullName: 'Me', role: role as UserRole, mustChangePassword: false };
    api = {
      list: vi.fn(() => of({ items: [pendingMission], page: 1, pageSize: 8, totalCount: 1, totalPages: 1 })),
      my: vi.fn(() => of([pendingMission])),
    };
    TestBed.configureTestingModule({
      imports: [MissionList],
      providers: [
        provideRouter([]),
        provideNzIcons([
          AppstoreOutline,
          EyeOutline,
          FileTextOutline,
          FilterOutline,
          LeftOutline,
          PlusOutline,
          RedoOutline,
          ReloadOutline,
          RightOutline,
          SearchOutline,
          ThunderboltOutline,
          UserOutline,
        ]),
        { provide: MissionsApi, useValue: api },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r-1', name: 'Phường 25, Quận Bình Thạnh' }]) } },
        { provide: Auth, useValue: { user: signal(user) } },
        { provide: NotificationsRealtime, useValue: { connect: vi.fn(), missionEvents$: new Subject() } },
      ],
    });
    fixture = TestBed.createComponent(MissionList);
    fixture.detectChanges();
  };

  const scopeButtons = (): string[] =>
    Array.from(fixture.nativeElement.querySelectorAll('.app-scope-tab') as NodeListOf<HTMLElement>).map((el) =>
      el.textContent!.trim(),
    );

  it('shows only "my missions" to an Inspector and never calls GET /missions', () => {
    setup('Inspector');
    expect(scopeButtons()).toEqual(['Nhiệm vụ của tôi']);
    expect(api.my).toHaveBeenCalled();
    expect(api.list).not.toHaveBeenCalled();
  });

  it('shows only "my missions" to a Technician', () => {
    setup('MaintenanceTechnician');
    expect(scopeButtons()).toEqual(['Nhiệm vụ của tôi']);
    expect(api.list).not.toHaveBeenCalled();
  });

  it('uses only my() for an Analyst and shows both scopes to a Manager', () => {
    setup('Analyst');
    expect(scopeButtons()).toEqual(['Nhiệm vụ của tôi']);
    expect(api.my).toHaveBeenCalled();
    expect(api.list).not.toHaveBeenCalled();
    TestBed.resetTestingModule();
    setup('Manager');
    expect(scopeButtons()).toEqual(['Nhiệm vụ của tôi', 'Tất cả nhiệm vụ']);
    expect(api.list).toHaveBeenCalled();
  });

  it('defaults to highest priority then newest for both my() and list() results', () => {
    const mk = (id: string, priority: string, createdAt: string) => ({ ...pendingMission, id, priority, createdAt }) as unknown as Mission;
    const unordered = [
      mk('normal-new', 'NORMAL', '2026-10-05T00:00:00Z'),
      mk('high-old', 'high', '2026-10-01T00:00:00Z'),
      mk('emergency', 'EMERGENCY', '2026-09-01T00:00:00Z'),
      mk('high-new', 'HIGH', '2026-10-03T00:00:00Z'),
    ];
    const ordered = ['emergency', 'high-new', 'high-old', 'normal-new'];
    const rowLinks = () =>
      Array.from(fixture.nativeElement.querySelectorAll('a.app-btn-action') as NodeListOf<HTMLAnchorElement>).map((a) =>
        a.getAttribute('href')!.split('/')[2],
      );

    setup('Inspector');
    expect(fixture.nativeElement.querySelector('select[aria-label="Sắp xếp danh sách"]').value).toBe('priority_desc');
    TestBed.resetTestingModule();

    const manager: AuthUser = { id: 'u-me', email: 'me@example.test', fullName: 'Me', role: 'Manager' as UserRole, mustChangePassword: false };
    TestBed.configureTestingModule({
      imports: [MissionList],
      providers: [
        provideRouter([]),
        provideNzIcons([AppstoreOutline, EyeOutline, FileTextOutline, FilterOutline, LeftOutline, PlusOutline, RedoOutline, ReloadOutline, RightOutline, SearchOutline, ThunderboltOutline, UserOutline]),
        {
          provide: MissionsApi,
          useValue: {
            list: vi.fn(() => of({ items: unordered, page: 1, pageSize: 8, totalCount: 4, totalPages: 1 })),
            my: vi.fn(() => of(unordered)),
          },
        },
        { provide: Auth, useValue: { user: signal(manager) } },
        { provide: NotificationsRealtime, useValue: { connect: vi.fn(), missionEvents$: new Subject() } },
      ],
    });
    fixture = TestBed.createComponent(MissionList);
    fixture.detectChanges();
    expect(rowLinks()).toEqual(ordered);
  });

  it('sends an Inspector with a pending assignment to the acceptance page', () => {
    setup('Inspector');
    const link = fixture.nativeElement.querySelector('a.app-btn-action') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/missions/m1/inspector');
  });

  it('sends a Manager to the mission dashboard', () => {
    setup('Manager');
    const link = fixture.nativeElement.querySelector('a.app-btn-action') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/missions/m1');
  });

  it('displays Khu vực column with regionName and em-dash fallback without "Chưa có tuyến"', () => {
    setup('Manager');
    const host = fixture.nativeElement as HTMLElement;
    const headers = Array.from(host.querySelectorAll('thead th')).map((th) => th.textContent?.trim());
    expect(headers).toContain('Khu vực');
    expect(headers).not.toContain('Khu vực / Tuyến');
    expect(host.textContent).toContain('Khu vực Hải Phòng');
    expect(host.textContent).not.toContain('Chưa có tuyến');

    TestBed.resetTestingModule();
    const noRegionMission = { ...pendingMission, regionName: undefined } as unknown as Mission;
    const user: AuthUser = { id: 'u-me', email: 'me@example.test', fullName: 'Me', role: 'Manager', mustChangePassword: false };
    TestBed.configureTestingModule({
      imports: [MissionList],
      providers: [
        provideRouter([]),
        provideNzIcons([AppstoreOutline, EyeOutline, FileTextOutline, FilterOutline, LeftOutline, PlusOutline, RedoOutline, ReloadOutline, RightOutline, SearchOutline, ThunderboltOutline, UserOutline]),
        {
          provide: MissionsApi,
          useValue: {
            list: vi.fn(() => of({ items: [noRegionMission], page: 1, pageSize: 10, totalCount: 1, totalPages: 1 })),
            my: vi.fn(() => of([noRegionMission])),
          },
        },
        { provide: Auth, useValue: { user: signal(user) } },
        { provide: NotificationsRealtime, useValue: { connect: vi.fn(), missionEvents$: new Subject() } },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r-1', name: 'Phường 25, Quận Bình Thạnh' }]) } },
      ],
    });
    fixture = TestBed.createComponent(MissionList);
    fixture.detectChanges();
    const cells = Array.from(fixture.nativeElement.querySelectorAll('tbody td') as NodeListOf<HTMLTableCellElement>);
    expect(cells[4]?.textContent?.trim()).toBe('—');
    expect(fixture.nativeElement.textContent).not.toContain('Chưa có tuyến');
  });

  it('resolves Khu vực column from regionId via RegionsApi when backend omits regionName', () => {
    TestBed.resetTestingModule();
    const regionIdOnlyMission = { ...pendingMission, regionName: undefined, regionId: 'r-1' } as unknown as Mission;
    const noRegionMission = { ...pendingMission, id: 'm2', missionCode: 'MS-002', regionName: undefined, regionId: undefined } as unknown as Mission;
    const user: AuthUser = { id: 'u-me', email: 'me@example.test', fullName: 'Me', role: 'Manager', mustChangePassword: false };
    TestBed.configureTestingModule({
      imports: [MissionList],
      providers: [
        provideRouter([]),
        provideNzIcons([AppstoreOutline, EyeOutline, FileTextOutline, FilterOutline, LeftOutline, PlusOutline, RedoOutline, ReloadOutline, RightOutline, SearchOutline, ThunderboltOutline, UserOutline]),
        {
          provide: MissionsApi,
          useValue: {
            list: vi.fn(() => of({ items: [regionIdOnlyMission, noRegionMission], page: 1, pageSize: 10, totalCount: 2, totalPages: 1 })),
            my: vi.fn(() => of([regionIdOnlyMission, noRegionMission])),
          },
        },
        { provide: RegionsApi, useValue: { getAll: () => of([{ id: 'r-1', name: 'Phường 25, Quận Bình Thạnh' }]) } },
        { provide: Auth, useValue: { user: signal(user) } },
        { provide: NotificationsRealtime, useValue: { connect: vi.fn(), missionEvents$: new Subject() } },
      ],
    });
    fixture = TestBed.createComponent(MissionList);
    fixture.detectChanges();
    const rows = Array.from(fixture.nativeElement.querySelectorAll('tbody tr') as NodeListOf<HTMLTableRowElement>);
    expect(rows[0]?.querySelectorAll('td')[4]?.textContent?.trim()).toBe('Phường 25, Quận Bình Thạnh');
    expect(rows[1]?.querySelectorAll('td')[4]?.textContent?.trim()).toBe('—');
  });
});
