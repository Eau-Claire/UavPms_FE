import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Marker } from 'maplibre-gl';
import { catchError, EMPTY, expand, finalize, merge, Observable, reduce, switchMap, tap } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import { LinesApi } from '../../../../core/services/lines-api';
import { ProjectsApi } from '../../../../core/services/projects-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { RegionLookup, RegionType } from '../../../../models/assets.models';
import { DRONE_READINESS_LABELS } from '../../../../models/drone-management.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectSummary } from '../../../../models/projects.models';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { EntityLink } from '../../../../shared/components/entity-link/entity-link';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { createLocalGisMap, fitLocalGisBounds, isValidCoordinate, resolveLocalMapMode, setLocalGisLines } from '../../../../shared/gis/local-gis';
import { statusColorClass, statusLabel } from '../../../../shared/status/status';
import { DEFAULT_PAGE_SIZE, formatVietnamDate } from '../../../../shared/utils';
import { RegionAssetsApi, RegionDrone, RegionTower } from '../../data-access/region-assets-api';

type RegionAssetTab = 'lines' | 'towers' | 'drones' | 'projects';

const LOAD_PAGE_SIZE = 100;
const ASSET_PAGE_SIZE = DEFAULT_PAGE_SIZE;

const PROJECT_STATUS_LABELS: Readonly<Record<string, string>> = {
  Draft: 'Bản nháp',
  Active: 'Đang triển khai',
  Completed: 'Hoàn thành',
  Cancelled: 'Đã hủy',
};

const PROJECT_STATUS_TONES: Readonly<Record<string, string>> = {
  Draft: 'app-badge tone-neutral',
  Active: 'app-badge tone-info',
  Completed: 'app-badge tone-success',
  Cancelled: 'app-badge tone-neutral',
};

const DRONE_OPERATIONAL_LABELS: Readonly<Record<string, string>> = {
  Available: 'Khả dụng',
  Reserved: 'Đã giữ chỗ',
  InUse: 'Đang làm nhiệm vụ',
  Maintenance: 'Bảo dưỡng',
  Unavailable: 'Tạm ngưng',
  Lost: 'Mất thiết bị',
};

const paginateSlice = <T>(items: readonly T[], page: number, pageSize: number): readonly T[] => {
  const start = (Math.max(1, page) - 1) * pageSize;
  return items.slice(start, start + pageSize);
};

const matchesQuery = (fields: readonly (string | null | undefined)[], query: string): boolean => {
  if (!query) return true;
  return fields.some((field) => (field ?? '').toLowerCase().includes(query));
};

@Component({
  selector: 'app-region-detail',
  imports: [ConfirmDialog, DecimalPipe, EntityLink, Pagination, ReactiveFormsModule, RouterLink],
  templateUrl: './region-detail.html',
  styleUrl: './region-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegionDetail {
  readonly id = input.required<string>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly regions = inject(RegionsApi);
  private readonly linesApi = inject(LinesApi);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly assets = inject(RegionAssetsApi);
  private readonly canvas = viewChild<ElementRef<HTMLDivElement>>('regionMap');

  protected readonly assetPageSize = ASSET_PAGE_SIZE;
  protected readonly canEdit = computed(() => canAccess(this.auth.user()?.role, ROUTE_ROLES.administration));
  protected readonly canChangeStatus = computed(() => canAccess(this.auth.user()?.role, ROUTE_ROLES.systemSettings));
  protected readonly canOpenLines = computed(() => canAccess(this.auth.user()?.role, ROUTE_ROLES.lineManagement));
  protected readonly backRoute = computed(() => this.canChangeStatus() ? '/admin/regions' : '/gis');

  protected readonly region = signal<RegionLookup | null>(null);
  protected readonly error = signal('');
  protected readonly editing = signal(false);
  protected readonly confirming = signal(false);
  protected readonly busy = signal(false);
  protected readonly actionError = signal('');
  protected readonly mapUnavailable = signal(false);
  protected readonly form = inject(FormBuilder).nonNullable.group({
    code: ['', [Validators.required, Validators.maxLength(50)]],
    name: ['', [Validators.required, Validators.maxLength(200)]],
    description: ['', Validators.maxLength(500)],
  });

  private readonly revision = signal(0);
  private readonly request = computed(() => ({ id: this.id(), revision: this.revision() }));

  protected readonly activeTab = signal<RegionAssetTab>('lines');
  protected readonly search = signal('');
  protected readonly page = signal(1);

  protected readonly linesList = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly linesLoading = signal(true);
  protected readonly linesError = signal('');

  protected readonly towers = signal<readonly RegionTower[]>([]);
  protected readonly towersLoading = signal(true);
  protected readonly towersError = signal('');

  protected readonly dronesList = signal<readonly RegionDrone[]>([]);
  protected readonly dronesLoading = signal(true);
  protected readonly dronesError = signal('');

  protected readonly projectsList = signal<readonly InspectionProjectSummary[]>([]);
  protected readonly projectsLoading = signal(true);
  protected readonly projectsError = signal('');

  protected readonly availableTabs = computed<readonly { readonly key: RegionAssetTab; readonly label: string; readonly count: number }[]>(() => {
    const tabs: { key: RegionAssetTab; label: string; count: number }[] = [
      { key: 'lines', label: 'Đường dây', count: this.linesList().length },
      { key: 'towers', label: 'Vị trí cột', count: this.towers().length },
      { key: 'drones', label: 'Thiết bị UAV', count: this.dronesList().length },
    ];
    if (this.canEdit()) {
      tabs.push({ key: 'projects', label: 'Đợt kiểm tra', count: this.projectsList().length });
    }
    return tabs;
  });

  protected readonly searchPlaceholder = computed(() => {
    switch (this.activeTab()) {
      case 'lines':
        return 'Tìm theo mã đường dây, tên đường dây';
      case 'towers':
        return 'Tìm theo mã cột, đường dây, loại cột, địa chỉ';
      case 'drones':
        return 'Tìm theo mã UAV, tên, model, serial';
      case 'projects':
        return 'Tìm theo mã đợt kiểm tra, tên đợt kiểm tra';
    }
  });

  protected readonly filteredLines = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.linesList().filter((line) => matchesQuery([line.lineCode, line.name], query));
  });
  protected readonly linesTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredLines().length / ASSET_PAGE_SIZE)));
  protected readonly pagedLines = computed(() => paginateSlice(this.filteredLines(), this.page(), ASSET_PAGE_SIZE));

  protected readonly filteredTowers = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.towers().filter((tower) => matchesQuery([tower.code, tower.lineCode, tower.towerType, tower.address], query));
  });
  protected readonly towersTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredTowers().length / ASSET_PAGE_SIZE)));
  protected readonly pagedTowers = computed(() => paginateSlice(this.filteredTowers(), this.page(), ASSET_PAGE_SIZE));

  protected readonly filteredDrones = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.dronesList().filter((drone) => matchesQuery([drone.code, drone.name, drone.model, drone.serialNumber], query));
  });
  protected readonly dronesTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredDrones().length / ASSET_PAGE_SIZE)));
  protected readonly pagedDrones = computed(() => paginateSlice(this.filteredDrones(), this.page(), ASSET_PAGE_SIZE));

  protected readonly filteredProjects = computed(() => {
    const query = this.search().trim().toLowerCase();
    return this.projectsList().filter((project) => matchesQuery([project.projectCode, project.name, project.managerName], query));
  });
  protected readonly projectsTotalPages = computed(() => Math.max(1, Math.ceil(this.filteredProjects().length / ASSET_PAGE_SIZE)));
  protected readonly pagedProjects = computed(() => paginateSlice(this.filteredProjects(), this.page(), ASSET_PAGE_SIZE));

  private readonly points = computed(() => this.towers().flatMap((tower) => {
    const { latitude, longitude } = tower;
    if (latitude === null || longitude === null || !isValidCoordinate(latitude, longitude)) return [];
    if (latitude === 0 && longitude === 0) return [];
    return [{ ...tower, latitude, longitude }];
  }));
  protected readonly center = computed(() => {
    const points = this.points();
    if (!points.length) return null;
    const lat = points.reduce((sum, point) => sum + point.latitude, 0) / points.length;
    const lng = points.reduce((sum, point) => sum + point.longitude, 0) / points.length;
    return [lng, lat] as const;
  });
  protected readonly level = computed(() => {
    const type = this.region()?.type;
    if (type === 'Ward') return 'Phường';
    if (type === 'Commune') return 'Xã';
    if (type === 'City') return 'Thành phố';
    if (type === 'Province') return 'Tỉnh';
    return '—';
  });

  constructor() {
    toObservable(this.request).pipe(
      switchMap(({ id }) => {
        this.region.set(null);
        this.error.set('');
        this.linesList.set([]);
        this.towers.set([]);
        this.dronesList.set([]);
        this.projectsList.set([]);
        this.editing.set(false);
        this.confirming.set(false);
        this.search.set('');
        this.page.set(1);
        if (!untracked(this.canEdit) && untracked(this.activeTab) === 'projects') {
          this.activeTab.set('lines');
        }
        return this.regions.get(id).pipe(
          tap((region) => this.region.set(region)),
          switchMap(() => this.loadGroups(id)),
          catchError((error: unknown) => {
            this.error.set(describeHttpError(error, 'Không thể tải chi tiết khu vực.'));
            return EMPTY;
          }),
        );
      }),
      takeUntilDestroyed(),
    ).subscribe();

    effect((cleanup) => {
      const canvas = this.canvas()?.nativeElement;
      const center = this.center();
      const points = this.points();
      const lineIds = this.linesList().map((line) => line.id);
      const paths = lineIds.map((id) => points.filter((point) => point.lineId === id && point.order !== null)
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
        .map((point) => [point.longitude, point.latitude] as const));
      if (!canvas || !center) return;
      const map = createLocalGisMap(canvas, {
        center, mode: resolveLocalMapMode(points, 'pmtiles'), scrollZoom: false,
      });
      this.mapUnavailable.set(!map);
      if (!map) return;
      const marker = new Marker().setLngLat([center[0], center[1]]).addTo(map);
      const markers = points.map((point) => {
        const dot = canvas.ownerDocument.createElement('span');
        dot.className = 'region-map-dot';
        return new Marker({ element: dot }).setLngLat([point.longitude, point.latitude]).addTo(map);
      });
      setLocalGisLines(map, paths, { sourceId: 'region-lines' });
      fitLocalGisBounds(map, points.map((point) => [point.longitude, point.latitude]), 36, 16);
      cleanup(() => {
        marker.remove();
        markers.forEach((item) => item.remove());
        map.remove();
      });
    });
  }

  protected reload(): void { this.revision.update((value) => value + 1); }

  protected selectTab(tab: RegionAssetTab): void {
    this.activeTab.set(tab);
    this.search.set('');
    this.page.set(1);
  }

  protected onTabKeydown(event: KeyboardEvent): void {
    const tabs = this.availableTabs().map((tab) => tab.key);
    const currentIndex = tabs.indexOf(this.activeTab());
    if (currentIndex < 0) return;
    let nextIndex = -1;
    if (event.key === 'ArrowRight') nextIndex = (currentIndex + 1) % tabs.length;
    else if (event.key === 'ArrowLeft') nextIndex = (currentIndex - 1 + tabs.length) % tabs.length;
    else if (event.key === 'Home') nextIndex = 0;
    else if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex < 0) return;
    event.preventDefault();
    const nextTab = tabs[nextIndex];
    this.selectTab(nextTab);
    const targetButton = (event.currentTarget as HTMLElement | null)?.parentElement?.querySelector<HTMLButtonElement>(`#region-tab-${nextTab}`);
    targetButton?.focus();
  }

  protected onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement | null)?.value ?? '');
    this.page.set(1);
  }

  protected goToPage(page: number): void {
    this.page.set(Math.max(1, page));
  }

  protected activeStatusLabel(isActive: boolean | null | undefined): string {
    if (isActive === null || isActive === undefined) return '—';
    return isActive ? 'Hoạt động' : 'Ngừng hoạt động';
  }

  protected activeStatusClass(isActive: boolean | null | undefined): string {
    if (isActive === null || isActive === undefined) return 'cell-muted';
    return isActive ? 'text-emerald-600 font-medium' : 'text-amber-700 font-medium';
  }

  protected droneOperationalLabel(drone: RegionDrone): string {
    if (drone.isActive === false) return 'Ngừng hoạt động';
    const raw = drone.operationalStatus ?? '';
    return DRONE_OPERATIONAL_LABELS[raw] || (raw ? statusLabel(raw) : 'Chưa rõ');
  }

  protected droneOperationalClass(drone: RegionDrone): string {
    if (drone.isActive === false) return 'text-amber-700 font-medium';
    return statusColorClass(drone.operationalStatus ?? '');
  }

  protected droneReadinessLabel(drone: RegionDrone): string {
    return DRONE_READINESS_LABELS[drone.readiness];
  }

  protected droneReadinessClass(drone: RegionDrone): string {
    return drone.readiness === 'Ready' ? 'text-emerald-600 font-medium' : 'text-amber-700 font-medium';
  }

  protected projectStatusLabel(status: string): string {
    return PROJECT_STATUS_LABELS[status] || status || '—';
  }

  protected projectStatusClass(status: string): string {
    return PROJECT_STATUS_TONES[status] || 'app-badge tone-neutral';
  }

  protected formatDate(iso: string | null | undefined): string {
    return formatVietnamDate(iso, '—');
  }

  protected startEdit(): void {
    const region = this.region();
    if (!region || !this.canEdit()) return;
    this.actionError.set('');
    this.form.reset({ code: region.code ?? '', name: region.name, description: region.description ?? '' });
    this.editing.set(true);
  }

  protected save(): void {
    const region = this.region();
    if (!region || !this.canEdit() || this.busy()) return;
    const value = this.form.getRawValue();
    if (this.form.invalid || !value.code.trim() || !value.name.trim()) {
      this.actionError.set('Kiểm tra mã và tên khu vực trước khi lưu.');
      return;
    }
    this.mutate(this.regions.update(region.id, {
      ...value, type: region.type as RegionType | undefined, parentId: region.parentId,
    }));
  }

  protected changeStatus(): void {
    const region = this.region();
    if (!region || !this.canChangeStatus() || this.busy() || region.isActive === undefined) return;
    this.mutate(this.regions.setStatus(region.id, !region.isActive));
  }

  private mutate(request: Observable<RegionLookup>): void {
    this.busy.set(true);
    this.actionError.set('');
    const id = this.id();
    request.pipe(takeUntilDestroyed(this.destroyRef), finalize(() => this.busy.set(false))).subscribe({
      next: () => { if (this.id() === id) this.reload(); },
      error: (error: unknown) => this.actionError.set(describeHttpError(error, 'Không thể cập nhật khu vực.')),
    });
  }

  private loadGroups(id: string): Observable<unknown> {
    this.linesLoading.set(true);
    this.linesError.set('');
    this.towersLoading.set(true);
    this.towersError.set('');
    this.dronesLoading.set(true);
    this.dronesError.set('');

    const lineRequest = this.linesApi.listAll(id).pipe(
      tap((lines) => this.linesList.set(lines)),
      catchError((error: unknown) => {
        this.linesError.set(describeHttpError(error, 'Không thể tải danh sách đường dây.'));
        return EMPTY;
      }),
      finalize(() => this.linesLoading.set(false)),
    );

    const towerRequest = this.assets.towers(id).pipe(
      tap((towers) => this.towers.set(towers)),
      catchError((error: unknown) => {
        this.towersError.set(describeHttpError(error, 'Không thể tải danh sách vị trí cột.'));
        return EMPTY;
      }),
      finalize(() => this.towersLoading.set(false)),
    );

    const droneRequest = this.assets.drones(id).pipe(
      tap((drones) => this.dronesList.set(drones)),
      catchError((error: unknown) => {
        this.dronesError.set(describeHttpError(error, 'Không thể tải danh sách thiết bị UAV.'));
        return EMPTY;
      }),
      finalize(() => this.dronesLoading.set(false)),
    );

    const requests: Observable<unknown>[] = [lineRequest, towerRequest, droneRequest];
    if (untracked(this.canEdit)) {
      this.projectsLoading.set(true);
      this.projectsError.set('');
      const fetchProjectPage = (number: number) => this.projectsApi.list({ regionId: id, page: number, pageSize: LOAD_PAGE_SIZE });
      const projectRequest = fetchProjectPage(1).pipe(
        expand(({ pagination }) => pagination.page < pagination.totalPages ? fetchProjectPage(pagination.page + 1) : EMPTY),
        reduce((items, result) => [...items, ...result.items], [] as InspectionProjectSummary[]),
        tap((items) => this.projectsList.set(items)),
        catchError((error: unknown) => {
          this.projectsError.set(describeHttpError(error, 'Không thể tải danh sách đợt kiểm tra.'));
          return EMPTY;
        }),
        finalize(() => this.projectsLoading.set(false)),
      );
      requests.push(projectRequest);
    }
    return merge(...requests);
  }
}
