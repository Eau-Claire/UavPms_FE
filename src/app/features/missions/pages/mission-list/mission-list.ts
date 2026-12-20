import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  OnDestroy,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { isAdminRole, isFieldRole, isManagerRole, roleFamily } from '../../../../core/auth/roles';
import { RegionsApi } from '../../../../core/services/regions-api';
import {
  MISSION_STATUSES,
  Mission,
  MissionPage,
  MissionStatus,
  normalizeMissionStatus,
} from '../../../../models/missions.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { DEFAULT_PAGE_SIZE } from '../../../../shared/utils';
import {
  priorityColorClass,
  priorityLabel,
  statusColorClass,
  statusLabel,
} from '../../../../shared/status/status';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import {
  MissionLink,
  MissionListScope,
  canViewAllMissions,
  formatMissionApprover,
  missionRowLink,
} from '../../data-access/mission-access';
import { MissionsApi } from '../../data-access/missions-api';

interface CachedMissionPage {
  readonly data: MissionPage;
  readonly cachedAt: number;
}

const CACHE_TTL_MS = 60_000;
const SEARCH_DEBOUNCE_MS = 300;

@Component({
  selector: 'app-mission-list',
  imports: [FeedbackToast, DatePipe, RouterLink, Pagination],
  templateUrl: './mission-list.html',
  styleUrl: './mission-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MissionList implements OnDestroy {
  private readonly api = inject(MissionsApi);
  private readonly realtime = inject(NotificationsRealtime);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly regionsApi = inject(RegionsApi, { optional: true });

  private readonly route = inject(ActivatedRoute, { optional: true });

  private activeLoadSub: Subscription | null = null;
  private searchTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly pageCache = new Map<string, CachedMissionPage>();
  private readonly userNameById = signal<ReadonlyMap<string, string>>(new Map());

  protected readonly user = computed(() => this.auth.user());
  protected readonly canCreateMission = computed(() => isManagerRole(this.user()?.role));
  /** Only SystemAdmin and Manager can select the all-missions scope. */
  protected readonly canViewAll = computed(() => canViewAllMissions(this.user()?.role));

  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly error = signal('');
  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  protected readonly search = signal('');
  protected readonly status = signal('');
  protected readonly awaitingOnly = signal(false);
  protected readonly priority = signal<string>('');
  protected readonly sortBy = signal<string>('priority');
  protected readonly sortDescending = signal<boolean>(true);
  protected readonly sortOption = signal<string>('priority_desc');
  protected readonly scope = signal<MissionListScope>(
    isManagerRole(this.auth.user()?.role) ? 'all' : 'my',
  );
  protected readonly response = signal<MissionPage>({
    items: [],
    page: 1,
    pageSize: DEFAULT_PAGE_SIZE,
    totalCount: 0,
    totalPages: 1,
  });
  private readonly regionNameById = signal<ReadonlyMap<string, string>>(new Map());

  protected readonly skeletonRows = readonlyRange(10);
  protected readonly statuses = MISSION_STATUSES;
  protected readonly priorityOptions: readonly { value: string; label: string }[] = [
    { value: '', label: 'Tất cả ưu tiên' },
    { value: 'EMERGENCY', label: 'Khẩn cấp' },
    { value: 'HIGH', label: 'Cao' },
    { value: 'NORMAL', label: 'Bình thường' },
  ];

  protected readonly hasActiveFilters = computed(() =>
    Boolean(
      this.search().trim() ||
      this.status() ||
      this.awaitingOnly() ||
      this.priority() ||
      this.sortOption() !== 'priority_desc',
    ),
  );

  constructor() {
    const params = this.route?.snapshot?.queryParamMap;
    const status = this.statuses.find(value => value === params?.get('status'));
    if (status) this.status.set(status);
    if (params?.get('focus') === 'awaiting-me' && isFieldRole(this.user()?.role)) {
      this.awaitingOnly.set(true);
      this.status.set('PendingAcceptance');
    }
    this.realtime.connect();
    this.realtime.missionEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((event) => {
      this.pageCache.clear();
      if (event.type === 'DISPATCHED') {
        this.load(this.page(), { forceRefresh: true });
        return;
      }

      this.response.update((curr) => {
        const index = curr.items.findIndex(
          (m) => m.id === event.missionId || m.missionCode === event.missionId,
        );
        if (index === -1) return curr;
        const newItems = [...curr.items];
        const target = newItems[index];
        newItems[index] = { ...target, status: liveStatus(event, target.status) };
        return { ...curr, items: newItems };
      });
    });

    // Vừa kết nối lại SignalR: tải lại trang hiện tại vì sự kiện trong lúc mất kết nối đã bị lỡ.
    this.realtime.resync$?.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.pageCache.clear();
      this.load(this.page(), { forceRefresh: true });
    });

    this.regionsApi
      ?.getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (regions) => {
          const map = new Map<string, string>();
          for (const region of regions) {
            const id = (region.id || '').trim().toLowerCase();
            const name = (region.name || '').trim();
            if (id && name) map.set(id, name);
          }
          this.regionNameById.set(map);
        },
        error: () => {
          // Không tự bịa tên khu vực khi danh sách khu vực chưa truy cập được.
        },
      });

    // Admin tra được tên mọi người; Manager chỉ biết tên chính mình (BE chỉ trả email người quản lý).
    if (isAdminRole(this.auth.user()?.role) && typeof this.api.getUserNameDirectory === 'function') {
      this.api
        .getUserNameDirectory()
        .pipe(takeUntilDestroyed(this.destroyRef))
        .subscribe({
          next: (names) => this.userNameById.set(names),
          error: (err: unknown) => this.error.set(describeHttpError(err, 'Không thể tải tên người quản lý nhiệm vụ.')),
        });
    }

    this.load(1);
  }

  ngOnDestroy(): void {
    this.activeLoadSub?.unsubscribe();
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
  }

  private getCacheKey(targetPage: number): string {
    return [
      this.scope(),
      this.status(),
      this.awaitingOnly(),
      this.priority(),
      this.search().trim().toLowerCase(),
      this.sortOption(),
      targetPage,
      this.pageSize(),
    ].join('|');
  }

  protected setScope(scope: MissionListScope): void {
    if (this.scope() === scope) return;
    if (scope === 'all' && !this.canViewAll()) return;
    this.scope.set(scope);
    this.load(1);
  }

  protected refresh(): void {
    this.pageCache.clear();
    this.load(this.page(), { forceRefresh: true });
  }

  protected load(targetPage = this.page(), options: { forceRefresh?: boolean } = {}): void {
    const cacheKey = this.getCacheKey(targetPage);
    if (!options.forceRefresh) {
      const cached = this.pageCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
        this.activeLoadSub?.unsubscribe();
        this.fetching.set(false);
        this.error.set('');
        this.page.set(cached.data.page);
        this.response.set(cached.data);
        return;
      }
    }

    this.activeLoadSub?.unsubscribe();
    this.fetching.set(true);
    this.error.set('');

    const filters = {
      page: targetPage,
      pageSize: this.pageSize(),
      search: this.search().trim(),
      status: this.status(),
      priority: this.priority(),
      sortBy: this.sortBy(),
      sortDescending: this.sortDescending(),
    };

    if (this.scope() === 'my' || !this.canViewAll()) {
      this.activeLoadSub = this.api.my().subscribe({
        next: (missions) => {
          const query = filters.search.toLowerCase();
          const candidates = this.awaitingOnly()
            ? missions.filter(mission => this.awaitsMyResponse(mission, Date.now()))
            : missions;
          const items = candidates.filter((mission) => {
            const matchesStatus = !filters.status || mission.status === filters.status;
            const matchesPriority =
              !filters.priority ||
              (mission.priority || 'NORMAL').toUpperCase() === filters.priority.toUpperCase();
            const matchesSearch =
              !query ||
              `${mission.title} ${mission.missionCode} ${mission.description}`
                .toLowerCase()
                .includes(query);
            return matchesStatus && matchesPriority && matchesSearch;
          });

          this.sortMissions(items);

          const totalPages = Math.max(1, Math.ceil(items.length / filters.pageSize));
          const resolvedPage = Math.min(targetPage, totalPages);
          const pageData: MissionPage = {
            items: items.slice(
              (resolvedPage - 1) * filters.pageSize,
              resolvedPage * filters.pageSize,
            ),
            page: resolvedPage,
            pageSize: filters.pageSize,
            totalCount: items.length,
            totalPages,
          };
          this.pageCache.set(cacheKey, { data: pageData, cachedAt: Date.now() });
          this.page.set(resolvedPage);
          this.response.set(pageData);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (error: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          this.error.set(this.errorMessage(error));
        },
      });
      return;
    }

    this.activeLoadSub = this.api.list(filters).subscribe({
      next: (page) => {
        // Giữ thứ tự ưu tiên + mới nhất ổn định ngay cả khi BE trả về chưa đúng thứ tự.
        const res: MissionPage = { ...page, items: this.sortMissions([...page.items]) };
        this.pageCache.set(cacheKey, { data: res, cachedAt: Date.now() });
        this.page.set(res.page);
        this.response.set(res);
        this.initialLoading.set(false);
        this.fetching.set(false);
      },
      error: (error: unknown) => {
        this.initialLoading.set(false);
        this.fetching.set(false);
        this.error.set(this.errorMessage(error));
      },
    });
  }

  /** Ưu tiên: EMERGENCY (3) > HIGH (2) > NORMAL (1); cùng mức thì nhiệm vụ tạo gần nhất đứng trước. */
  private sortMissions(items: Mission[]): Mission[] {
    if (this.sortBy() === 'priority') {
      const priorityWeight: Record<string, number> = { EMERGENCY: 3, HIGH: 2, NORMAL: 1 };
      return items.sort((a, b) => {
        const weightA = priorityWeight[(a.priority || 'NORMAL').toUpperCase()] || 1;
        const weightB = priorityWeight[(b.priority || 'NORMAL').toUpperCase()] || 1;
        if (weightA !== weightB)
          return this.sortDescending() ? weightB - weightA : weightA - weightB;
        return (b.createdAt || '').localeCompare(a.createdAt || '');
      });
    }
    return items.sort((a, b) =>
      this.sortDescending()
        ? (b.createdAt || '').localeCompare(a.createdAt || '')
        : (a.createdAt || '').localeCompare(b.createdAt || ''),
    );
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.search.set(target?.value ?? '');
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
    }
    this.searchTimer = setTimeout(() => {
      this.load(1);
    }, SEARCH_DEBOUNCE_MS);
  }

  private awaitsMyResponse(mission: Mission, now: number): boolean {
    const user = this.user();
    const userId = user?.id?.toLowerCase();
    const family = roleFamily(user?.role);
    const deadline = Date.parse(mission.confirmationDeadline ?? '');
    if (!userId || deadline <= now) return false;
    return mission.team?.some(member =>
      member.userId.toLowerCase() === userId &&
      roleFamily(member.assignmentRole) === family &&
      member.status.toLowerCase() === 'active' &&
      member.responseStatus === 'PENDING',
    ) ?? false;
  }

  protected onStatusEvent(event: Event): void {
    this.awaitingOnly.set(false);
    const target = event.target as HTMLSelectElement | null;
    this.status.set(target?.value ?? '');
    this.load(1);
  }

  protected onPriorityEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.priority.set(target?.value ?? '');
    this.load(1);
  }

  protected onSortEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    const value = target?.value ?? 'priority_desc';
    this.sortOption.set(value);
    switch (value) {
      case 'createdAt_asc':
        this.sortBy.set('createdAt');
        this.sortDescending.set(false);
        break;
      case 'priority_desc':
        this.sortBy.set('priority');
        this.sortDescending.set(true);
        break;
      case 'priority_asc':
        this.sortBy.set('priority');
        this.sortDescending.set(false);
        break;
      default:
        // 'createdAt_desc' (Mới nhất)
        this.sortBy.set('createdAt');
        this.sortDescending.set(true);
        break;
    }
    this.load(1);
  }

  protected resetFilters(): void {
    if (this.searchTimer) {
      clearTimeout(this.searchTimer);
      this.searchTimer = null;
    }
    this.search.set('');
    this.awaitingOnly.set(false);
    this.status.set('');
    this.priority.set('');
    this.sortOption.set('priority_desc');
    this.sortBy.set('priority');
    this.sortDescending.set(true);
    this.load(1);
  }

  protected goToPage(targetPage: number): void {
    const nextPage = Math.min(
      Math.max(1, Math.trunc(targetPage)),
      Math.max(1, this.response().totalPages),
    );
    if (nextPage === this.page()) return;
    this.load(nextPage);
  }

  protected rowLink(mission: Mission): MissionLink {
    return missionRowLink(mission, this.user()?.role, this.user()?.id);
  }

  protected regionLabel(mission: Mission): string {
    const directName = mission.regionName?.trim();
    if (directName) return directName;
    const regionId = mission.regionId?.trim().toLowerCase();
    if (regionId) {
      return this.regionNameById().get(regionId) || '—';
    }
    return '—';
  }

  /** Người quản lý nhiệm vụ (managerId): tên, không bao giờ hiện email. */
  protected managerLabel(mission: Mission): string {
    const managerId = (mission.managerId || '').toLowerCase();
    const me = this.auth.user();
    const own = managerId && me?.id?.toLowerCase() === managerId ? me.fullName : undefined;
    const resolved = this.userNameById().get(managerId) ?? own;
    return formatMissionApprover(mission, resolved) || '—';
  }

  protected statusLabel(status: string): string {
    const normalized = normalizeMissionStatus(status);
    if (normalized === 'Completed') return 'Hoàn thành';
    return statusLabel(normalized);
  }

  protected statusColorClass(status: string): string {
    const normalized = normalizeMissionStatus(status);
    if (normalized === 'Completed') return 'text-emerald-600 font-medium';
    return statusColorClass(normalized);
  }

  protected readonly priorityLabel = priorityLabel;
  protected readonly priorityColorClass = priorityColorClass;

  private errorMessage(error: unknown): string {
    if (error instanceof HttpErrorResponse && (error.status === 401 || error.status === 403)) {
      return 'Bạn không có quyền xem danh sách nhiệm vụ này.';
    }
    return describeHttpError(error, 'Không thể tải danh sách nhiệm vụ.');
  }
}

function readonlyRange(count: number): readonly number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}

function liveStatus(
  event: { type: string; status?: string | null },
  current: MissionStatus,
): MissionStatus {
  if (event.status) return normalizeMissionStatus(event.status);
  if (event.type === 'SUSPENDED') return 'Suspended';
  if (event.type === 'CANCELLED') return 'Cancelled';
  if (event.type === 'CHECKED_IN') return 'Ready';
  if (event.type === 'STARTED') return 'InProgress';
  if (event.type === 'COMPLETED') return 'Completed';
  return current;
}
