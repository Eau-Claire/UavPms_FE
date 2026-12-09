import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ToastService } from '../../../../core/toast/toast.service';
import { InspectionProjectDetail, ProjectMakeupPage } from '../../../../models/projects.models';
import { ProjectsApi } from '../../data-access/projects-api';
import { ProjectDetail } from './project-detail';

const makeTowers = (count: number) =>
  Array.from({ length: count }, (_, idx) => {
    const seq = idx + 1;
    const isLineB = seq % 2 === 0;
    return {
      towerId: `t${seq}`,
      towerCode: `HCM-TNP-${isLineB ? '172' : '171'}-T${String(seq).padStart(2, '0')}`,
      transmissionLineId: isLineB ? 'l2' : 'l1',
      transmissionLineCode: isLineB ? 'LN-HCM-TDUC-172' : 'LN-HCM-TDUC-171',
      sequenceOrder: seq,
      towerType: 'Cột thép néo góc',
      isInspected: seq % 3 === 0,
      lastConfirmedAt: seq % 3 === 0 ? '2026-12-05T03:30:00Z' : null,
    };
  });

const makeMissions = (count: number) =>
  Array.from({ length: count }, (_, idx) => {
    const seq = idx + 1;
    return {
      id: `m${seq}`,
      missionCode: `MS-2026-${String(seq).padStart(2, '0')}`,
      title: `Bay kiểm tra tuyến ${seq}`,
      status: 'InProgress',
      plannedStart: '2026-12-05T01:00:00Z',
      plannedEnd: '2026-12-05T04:00:00Z',
      createdAt: null,
    };
  });

const makeDetail = (
  status: 'Draft' | 'Active' | 'Completed' | 'Cancelled',
  overrides: Partial<InspectionProjectDetail['project']> = {},
  towerCount = 1,
  missionCount = 1,
): InspectionProjectDetail => ({
  project: {
    id: 'p1',
    projectCode: 'DKT-2026-01',
    name: 'Đợt kiểm tra lưới 110kV Khu CNC',
    description: 'Kiểm tra định kỳ toàn tuyến Q4/2026.',
    regionId: 'r1',
    regionName: 'Phường Tăng Nhơn Phú',
    managerId: 'u1',
    managerName: 'Nguyễn Văn An',
    status,
    startDate: '2026-12-01T00:00:00Z',
    endDate: '2026-12-31T16:59:59Z',
    earlyCloseReason: null,
    closedAt: null,
    totalScopeTowerCount: 14,
    inspectedTowerCount: 0,
    progressPercent: 0,
    activeMissionCount: 1,
    createdAt: null,
    updatedAt: null,
    ...overrides,
  },
  towers: makeTowers(towerCount),
  missions: makeMissions(missionCount),
});

const EMPTY_MAKEUP: ProjectMakeupPage = {
  items: [],
  pagination: { page: 1, pageSize: 10, totalItems: 0, totalPages: 1 },
};

describe('ProjectDetail UX Pilot Round 2 (FE-REQ-215-ux-pilot-projects)', () => {
  let fixture: ComponentFixture<ProjectDetail>;
  let api: Record<'get' | 'makeupTowers' | 'activate' | 'complete' | 'cancel', ReturnType<typeof vi.fn>>;

  async function setup(): Promise<HTMLElement> {
    TestBed.configureTestingModule({
      imports: [ProjectDetail],
      providers: [
        provideRouter([]),
        { provide: ProjectsApi, useValue: api },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
      ],
    });
    fixture = TestBed.createComponent(ProjectDetail);
    fixture.componentRef.setInput('id', 'p1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  function clickTab(root: HTMLElement, labelPart: string): void {
    const tab = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')].find((el) =>
      el.textContent?.includes(labelPart),
    );
    expect(tab).not.toBeUndefined();
    tab!.click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    api = {
      get: vi.fn().mockReturnValue(of(makeDetail('Draft'))),
      makeupTowers: vi.fn().mockReturnValue(of(EMPTY_MAKEUP)),
      activate: vi.fn(),
      complete: vi.fn(),
      cancel: vi.fn(),
    };
  });

  it('V2-02: renders project name as H1, keeps projectCode in breadcrumb, uses plain semantic status text without pill/dot, and removes vertical divider', async () => {
    const root = await setup();
    const breadcrumb = root.querySelector('.page-breadcrumb');
    expect(breadcrumb?.textContent).toContain('DKT-2026-01');

    const titleRow = root.querySelector('.page-title-row');
    expect(titleRow).not.toBeNull();
    expect(titleRow?.querySelector('h1')?.textContent?.trim()).toBe('Đợt kiểm tra lưới 110kV Khu CNC');

    const statusText = titleRow?.querySelector('.project-status-text');
    expect(statusText).not.toBeNull();
    expect(statusText?.classList.contains('app-badge')).toBe(true);
    expect(statusText?.querySelector('.status-dot')).toBeNull();
    expect(root.querySelector('.project-status-tag')).toBeNull();
    expect(statusText?.textContent?.trim()).toBe('Bản nháp');

    const actions = root.querySelector('.head-actions')!;
    expect(actions.querySelector('.head-actions-divider')).toBeNull();
    expect(actions.querySelector('button.btn-danger-outline')?.textContent?.trim()).toBe('Hủy đợt kiểm tra');

    const primaryButtons = actions.querySelectorAll('.app-btn-primary');
    expect(primaryButtons).toHaveLength(1);
    const actionButtons = [...actions.querySelectorAll('button')];
    expect(actionButtons[actionButtons.length - 1]).toBe(primaryButtons[0]);
  });

  it('V2-03: displays exactly 8 metadata cells (2x4 grid, no project name field) and puts description/earlyCloseReason in full-width section', async () => {
    api.get.mockReturnValue(
      of(
        makeDetail('Completed', {
          closedAt: '2026-12-25T10:00:00Z',
          earlyCloseReason: 'Đã hoàn thành kiểm tra sớm hơn dự kiến',
        }),
      ),
    );
    const root = await setup();
    const metaGrid = root.querySelector('.line-meta-grid')!;
    const labels = [...metaGrid.querySelectorAll('.meta-label')].map((el) => el.textContent?.trim());

    expect(labels).toEqual([
      'Mã đợt kiểm tra',
      'Khu vực',
      'Quản lý',
      'Tiến độ kiểm tra',
      'Ngày bắt đầu',
      'Ngày kết thúc dự kiến',
      'Ngày kết thúc thực tế',
      'Nhiệm vụ đang mở',
    ]);
    expect(metaGrid.textContent).toContain('25/12/2026');

    const fullSection = root.querySelector('.line-overview-card .meta-full-section');
    expect(fullSection).not.toBeNull();
    expect(fullSection?.textContent).toContain('Mô tả');
    expect(fullSection?.textContent).toContain('Kiểm tra định kỳ toàn tuyến Q4/2026.');
    expect(fullSection?.textContent).toContain('Lý do đóng sớm');
    expect(fullSection?.textContent).toContain('Đã hoàn thành kiểm tra sớm hơn dự kiến');
  });

  it('V2-04: groups 3 tables into 3 horizontal tabs, defaults to Tab 1, and renders only the active tab table', async () => {
    api.makeupTowers.mockReturnValue(
      of({
        items: [
          {
            towerId: 't1',
            towerCode: 'HCM-TNP-171-T01',
            transmissionLineCode: 'LN-HCM-TDUC-171',
            sequenceOrder: 1,
            towerType: 'Cột thép',
            lastStatus: 'Pending',
            lastSkippedReason: 'Mưa lớn',
            lastSkippedMissionCode: 'MS-2026-01',
            lastSkippedAt: null,
          },
        ],
        pagination: { page: 1, pageSize: 10, totalItems: 1, totalPages: 1 },
      }),
    );
    const root = await setup();
    expect(api.makeupTowers).toHaveBeenCalledWith('p1', 1, 10);

    const tabs = [...root.querySelectorAll<HTMLButtonElement>('[role="tab"]')];
    expect(tabs).toHaveLength(3);
    expect(tabs[0].getAttribute('aria-selected')).toBe('true');
    expect(tabs[0].textContent).toContain('Phạm vi cột (1)');
    expect(tabs[1].textContent).toContain('Nhiệm vụ thuộc đợt kiểm tra (1)');
    expect(tabs[2].textContent).toContain('Cột chờ bay bù (1)');

    expect(root.querySelectorAll('table.app-data-table')).toHaveLength(1);
    expect(root.querySelector('[aria-labelledby="project-towers-title"] colgroup')).not.toBeNull();
    expect(root.querySelector('.col-center')).toBeNull();
    expect(root.querySelector('[aria-labelledby="project-towers-title"] tbody a.code-link')?.getAttribute('href')).toBe('/towers/t1');

    clickTab(root, 'Nhiệm vụ thuộc đợt kiểm tra');
    expect(root.querySelectorAll('table.app-data-table')).toHaveLength(1);
    expect(root.querySelector('[aria-labelledby="project-missions-title"] tbody a.code-link')?.getAttribute('href')).toBe('/missions/m1');

    clickTab(root, 'Cột chờ bay bù');
    expect(root.querySelectorAll('table.app-data-table')).toHaveLength(1);
    expect(root.querySelector('[aria-labelledby="project-makeup-title"] tbody a.code-link')?.getAttribute('href')).toBe('/towers/t1');
    expect(root.querySelector('.tab-panel-card footer.app-pagination-footer')).not.toBeNull();
  });

  it('V2-04: paginates Tab 1 and Tab 2 with pageSize = 10 and supports Tab 1 search/filter/sort + Tab 2 search', async () => {
    api.get.mockReturnValue(of(makeDetail('Active', {}, 12, 12)));
    const root = await setup();

    expect(root.querySelectorAll('[aria-labelledby="project-towers-title"] tbody tr')).toHaveLength(10);
    const nextBtn = root.querySelector<HTMLButtonElement>('.tab-panel-card button[aria-label="Trang sau"]')!;
    nextBtn.click();
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-labelledby="project-towers-title"] tbody tr')).toHaveLength(2);

    const statusSelect = root.querySelector<HTMLSelectElement>('#project-tower-status-filter')!;
    statusSelect.value = 'inspected';
    statusSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-labelledby="project-towers-title"] tbody tr')).toHaveLength(4);

    statusSelect.value = 'all';
    statusSelect.dispatchEvent(new Event('change'));
    const towerSearch = root.querySelector<HTMLInputElement>('#project-tower-search')!;
    towerSearch.value = 'T12';
    towerSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-labelledby="project-towers-title"] tbody tr')).toHaveLength(1);
    expect(root.querySelector('[aria-labelledby="project-towers-title"] tbody a.code-link')?.textContent?.trim()).toBe('HCM-TNP-172-T12');

    towerSearch.value = '';
    towerSearch.dispatchEvent(new Event('input'));
    const towerSort = root.querySelector<HTMLSelectElement>('#project-tower-sort')!;
    towerSort.value = 'seq-desc';
    towerSort.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelector('[aria-labelledby="project-towers-title"] tbody a.code-link')?.textContent?.trim()).toBe('HCM-TNP-172-T12');

    clickTab(root, 'Nhiệm vụ thuộc đợt kiểm tra');
    expect(root.querySelectorAll('[aria-labelledby="project-missions-title"] tbody tr')).toHaveLength(10);
    const missionSearch = root.querySelector<HTMLInputElement>('#project-mission-search')!;
    missionSearch.value = 'MS-2026-11';
    missionSearch.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-labelledby="project-missions-title"] tbody tr')).toHaveLength(1);
    expect(root.querySelector('[aria-labelledby="project-missions-title"] tbody a.code-link')?.textContent?.trim()).toBe('MS-2026-11');
  });

  it('V2-04: keeps makeup table pagination footer mounted even when totalItems is 0', async () => {
    const root = await setup();
    clickTab(root, 'Cột chờ bay bù');
    const makeupPanel = root.querySelector('[aria-labelledby="project-makeup-title"]')!;
    expect(makeupPanel).not.toBeNull();
    expect(root.querySelector('.tab-panel-card footer.app-pagination-footer')).not.toBeNull();
  });

  it('V2-04: supports Tab 3 search and sort on makeup towers', async () => {
    api.makeupTowers.mockReturnValue(
      of({
        items: [
          {
            towerId: 't1',
            towerCode: 'HCM-TNP-171-T01',
            transmissionLineCode: 'LN-HCM-TDUC-171',
            sequenceOrder: 1,
            towerType: 'Cột thép',
            lastStatus: 'Pending',
            lastSkippedReason: 'Mưa lớn',
            lastSkippedMissionCode: 'MS-2026-01',
            lastSkippedAt: null,
          },
          {
            towerId: 't2',
            towerCode: 'HCM-TNP-172-T02',
            transmissionLineCode: 'LN-HCM-TDUC-172',
            sequenceOrder: 2,
            towerType: 'Cột thép',
            lastStatus: 'Pending',
            lastSkippedReason: 'Gió mạnh',
            lastSkippedMissionCode: 'MS-2026-02',
            lastSkippedAt: null,
          },
        ],
        pagination: { page: 1, pageSize: 10, totalItems: 2, totalPages: 1 },
      }),
    );
    const root = await setup();
    clickTab(root, 'Cột chờ bay bù');

    const sortSelect = root.querySelector<HTMLSelectElement>('#project-makeup-sort')!;
    expect(sortSelect).not.toBeNull();
    sortSelect.value = 'seq-desc';
    sortSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(root.querySelector('[aria-labelledby="project-makeup-title"] tbody a.code-link')?.textContent?.trim()).toBe('HCM-TNP-172-T02');

    const searchInput = root.querySelector<HTMLInputElement>('#project-makeup-search')!;
    expect(searchInput).not.toBeNull();
    searchInput.value = 'MS-2026-01';
    searchInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(root.querySelectorAll('[aria-labelledby="project-makeup-title"] tbody tr')).toHaveLength(1);
    expect(root.querySelector('[aria-labelledby="project-makeup-title"] tbody a.code-link')?.textContent?.trim()).toBe('HCM-TNP-171-T01');
  });
});
