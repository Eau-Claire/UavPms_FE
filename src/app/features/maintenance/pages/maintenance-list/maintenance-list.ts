import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, OnDestroy, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { Subscription, Subject, debounceTime, distinctUntilChanged } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import {
  MaintenancePriorityFilter,
  MaintenanceTicket,
  MaintenanceTicketPage,
  TICKET_STATUSES,
  TicketStatus,
} from '../../../../models/maintenance.models';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { statusColorClass, statusLabel } from '../../../../shared/status/status';
import { formatVietnamDate } from '../../../../shared/utils';
import { NotificationsRealtime } from '../../../notifications/data-access/notifications-realtime';
import { MaintenanceApi, maintenanceErrorMessage } from '../../data-access/maintenance-api';
import {
  cleanPersonName,
  isClosedStatus,
  isEmergencyPriority,
  isMaintenanceManager,
  isMaintenanceTechnician,
  maintenancePriorityColorClass,
  maintenancePriorityLabel,
} from '../../data-access/maintenance-labels';

const EMPTY_PAGE: MaintenanceTicketPage = { items: [], totalCount: 0, page: 1, pageSize: 10 };
const CACHE_TTL_MS = 60_000;

interface CachedMaintenancePage {
  readonly data: MaintenanceTicketPage;
  readonly cachedAt: number;
}

interface PriorityFilterOption {
  readonly value: Exclude<MaintenancePriorityFilter, ''>;
  readonly label: string;
}

@Component({
  selector: 'app-maintenance-list',
  imports: [FeedbackToast, RouterLink, Pagination],
  templateUrl: './maintenance-list.html',
  styleUrl: './maintenance-list.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MaintenanceList implements OnDestroy {
  private readonly api = inject(MaintenanceApi);
  private readonly auth = inject(Auth);
  private readonly destroyRef = inject(DestroyRef);
  private readonly realtime = inject(NotificationsRealtime);

  private activeLoadSub: Subscription | null = null;
  private readonly pageCache = new Map<string, CachedMaintenancePage>();
  private readonly searchInput$ = new Subject<string>();

  protected readonly statuses = TICKET_STATUSES;
  protected readonly priorityOptions: readonly PriorityFilterOption[] = [
    { value: 'Emergency', label: 'Nghiêm trọng' },
    { value: 'Normal', label: 'Thông thường' },
  ];
  protected readonly skeletonRows = readonlyRange(10);

  protected readonly isManager = computed(() => isMaintenanceManager(this.auth.user()?.role));
  protected readonly isTechnician = computed(() => isMaintenanceTechnician(this.auth.user()?.role));
  protected readonly usesMyTasks = computed(() => this.isTechnician());

  protected readonly page = signal<MaintenanceTicketPage>(EMPTY_PAGE);
  protected readonly myTickets = signal<readonly MaintenanceTicket[]>([]);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loadError = signal('');
  protected readonly currentPage = signal(1);
  protected readonly pageSize = signal(10);
  protected readonly technicianNames = signal<ReadonlyMap<string, string>>(new Map());
  protected readonly loadedAt = signal(Date.now());

  protected readonly searchInput = signal('');
  protected readonly searchQuery = signal('');
  protected readonly statusFilter = signal<TicketStatus | ''>('');
  protected readonly priorityFilter = signal<MaintenancePriorityFilter>('');
  protected readonly sortBy = signal<'priority_desc' | 'priority_asc' | 'date_desc' | 'date_asc'>('priority_desc');

  // Khóa viết thường để EMERGENCY / Emergency / emergency đều xếp cùng một mức.
  private static readonly PRIORITY_WEIGHT: Record<string, number> = {
    emergency: 4,
    high: 3,
    medium: 2,
    low: 1,
  };

  protected readonly hasFilters = computed(() =>
    Boolean(
      this.searchInput().trim() ||
        this.searchQuery() ||
        this.statusFilter() ||
        this.priorityFilter() ||
        this.sortBy() !== 'priority_desc',
    ),
  );

  protected readonly rows = computed<readonly MaintenanceTicket[]>(() => {
    const priority = this.priorityFilter();
    let list: readonly MaintenanceTicket[];
    if (!this.usesMyTasks()) {
      list = this.page().items;
      // BE không có enum Normal: khi lọc "Thông thường", lọc client-side các phiếu khác Emergency.
      if (priority === 'Normal') {
        list = list.filter((ticket) => !isEmergencyPriority(ticket.priority));
      }
    } else {
      const currentUserId = this.auth.user()?.id?.trim().toLowerCase() ?? '';
      const status = this.statusFilter();
      // Chỉ hiển thị phiếu được giao chính thức cho kỹ thuật viên đang đăng nhập; bỏ qua phiếu chưa giao hoặc giao cho người khác.
      list = this.myTickets().filter((ticket) => {
        const assignedToUserId = ticket.technicianId?.trim().toLowerCase() ?? '';
        const isOfficiallyAssigned =
          Boolean(currentUserId) && Boolean(assignedToUserId) && assignedToUserId === currentUserId;
        if (!isOfficiallyAssigned) return false;
        const matchesStatus = !status || ticket.status === status || (status === 'Closed' && isClosedStatus(ticket.status));
        if (!matchesStatus) return false;
        if (priority === 'Emergency') return isEmergencyPriority(ticket.priority);
        if (priority === 'Normal') return !isEmergencyPriority(ticket.priority);
        return true;
      });
    }

    const query = this.searchQuery().trim().toLowerCase();
    if (query) {
      list = list.filter((ticket) => this.matchesSearch(ticket, query));
    }

    const sort = this.sortBy();
    return [...list].sort((a, b) => {
      if (sort === 'priority_desc' || sort === 'priority_asc') {
        const weightA = MaintenanceList.PRIORITY_WEIGHT[(a.priority ?? '').toLowerCase()] ?? 0;
        const weightB = MaintenanceList.PRIORITY_WEIGHT[(b.priority ?? '').toLowerCase()] ?? 0;
        const diff = sort === 'priority_desc' ? weightB - weightA : weightA - weightB;
        if (diff !== 0) return diff;
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        return timeB - timeA;
      }
      const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
      const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
      return sort === 'date_asc' ? timeA - timeB : timeB - timeA;
    });
  });

  protected readonly totalRecords = computed(() =>
    !this.usesMyTasks() && !this.searchQuery().trim() && this.priorityFilter() !== 'Normal'
      ? this.page().totalCount
      : this.rows().length,
  );

  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.totalRecords() / this.pageSize())),
  );

  protected readonly pagedRows = computed<readonly MaintenanceTicket[]>(() => {
    if (!this.usesMyTasks()) return this.rows();
    const start = (this.currentPage() - 1) * this.pageSize();
    return this.rows().slice(start, start + this.pageSize());
  });

  constructor() {
    this.searchInput$
      .pipe(debounceTime(300), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
      .subscribe((term) => {
        this.searchQuery.set(term.trim());
        this.currentPage.set(1);
        if (!this.usesMyTasks()) {
          this.load(1);
        }
      });

    if (this.isManager()) {
      this.api.technicians().pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
        next: (technicians) =>
          this.technicianNames.set(
            new Map(technicians.map((technician) => [technician.id, technician.fullName || technician.email])),
          ),
        error: () => this.technicianNames.set(new Map()),
      });
    }

    this.load(1);

    this.realtime.connect();
    this.realtime.joinMaintenanceList();
    this.realtime.maintenanceEvents$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => this.refresh());
    this.realtime.notifications$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((notification) => {
      const referenceType = (notification.referenceType ?? '').toLowerCase();
      if (referenceType.includes('maintenance') || referenceType.includes('ticket')) this.refresh();
    });
  }

  ngOnDestroy(): void {
    this.activeLoadSub?.unsubscribe();
    this.realtime.leaveMaintenanceList();
  }

  private getCacheKey(targetPage: number): string {
    return `${this.searchQuery().trim().toLowerCase()}|${this.statusFilter()}|${this.priorityFilter()}|${targetPage}|${this.pageSize()}`;
  }

  protected refresh(): void {
    this.pageCache.clear();
    this.load(this.currentPage(), { forceRefresh: true });
  }

  protected load(targetPage = this.currentPage(), options: { forceRefresh?: boolean } = {}): void {
    const safePage = Math.max(1, targetPage);
    if (this.usesMyTasks()) {
      this.activeLoadSub?.unsubscribe();
      this.fetching.set(true);
      this.loadError.set('');
      this.loadedAt.set(Date.now());
      this.activeLoadSub = this.api.mine().subscribe({
        next: (mine) => {
          this.myTickets.set(mine);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (error: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          this.loadError.set(maintenanceErrorMessage(error, 'Không thể tải danh sách phiếu bảo trì.'));
        },
      });
      return;
    }

    const cacheKey = this.getCacheKey(safePage);
    if (!options.forceRefresh) {
      const cached = this.pageCache.get(cacheKey);
      if (cached && Date.now() - cached.cachedAt < CACHE_TTL_MS) {
        this.activeLoadSub?.unsubscribe();
        this.fetching.set(false);
        this.loadError.set('');
        this.currentPage.set(safePage);
        this.page.set(cached.data);
        return;
      }
    }

    this.activeLoadSub?.unsubscribe();
    this.fetching.set(true);
    this.loadError.set('');
    this.loadedAt.set(Date.now());

    const searchTerm = this.searchQuery().trim();
    const requestPriority = this.priorityFilter() === 'Emergency' ? 'Emergency' : '';
    this.activeLoadSub = this.api
      .list({
        page: safePage,
        pageSize: this.pageSize(),
        status: this.statusFilter(),
        priority: requestPriority,
        ...(searchTerm ? { search: searchTerm } : {}),
      })
      .subscribe({
        next: (data) => {
          this.pageCache.set(cacheKey, { data, cachedAt: Date.now() });
          this.currentPage.set(safePage);
          this.page.set(data);
          this.initialLoading.set(false);
          this.fetching.set(false);
        },
        error: (error: unknown) => {
          this.initialLoading.set(false);
          this.fetching.set(false);
          this.loadError.set(maintenanceErrorMessage(error, 'Không thể tải danh sách phiếu bảo trì.'));
        },
      });
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    const value = target?.value ?? '';
    this.searchInput.set(value);
    this.searchInput$.next(value);
  }

  protected onStatusEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.statusFilter.set((target?.value ?? '') as TicketStatus | '');
    this.currentPage.set(1);
    if (!this.usesMyTasks()) {
      this.load(1);
    }
  }

  protected onPriorityEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.priorityFilter.set((target?.value ?? '') as MaintenancePriorityFilter);
    this.currentPage.set(1);
    if (!this.usesMyTasks()) {
      this.load(1);
    }
  }

  protected onSortEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.sortBy.set(
      (target?.value ?? 'priority_desc') as 'priority_desc' | 'priority_asc' | 'date_desc' | 'date_asc',
    );
  }

  protected goToPage(targetPage: number): void {
    const clamped = Math.max(1, Math.min(targetPage, this.totalPages()));
    if (clamped === this.currentPage()) return;
    if (!this.usesMyTasks()) {
      this.load(clamped);
    } else {
      this.currentPage.set(clamped);
    }
  }

  protected resetFilters(): void {
    this.searchInput.set('');
    this.searchQuery.set('');
    this.searchInput$.next('');
    this.statusFilter.set('');
    this.priorityFilter.set('');
    this.sortBy.set('priority_desc');
    this.currentPage.set(1);
    if (!this.usesMyTasks()) {
      this.load(1);
    }
  }

  private matchesSearch(ticket: MaintenanceTicket, query: string): boolean {
    const candidates = [
      ticket.ticketCode,
      ticket.description,
      ticket.anomaly?.categoryName,
      ticket.anomaly?.categoryCode,
      ticket.tower?.towerCode,
      this.technicianName(ticket),
      ticket.technician?.fullName,
      ticket.technician?.email,
    ];
    return candidates.some((field) => Boolean(field) && field!.toLowerCase().includes(query));
  }

  protected isOverdue(ticket: MaintenanceTicket): boolean {
    return (
      Boolean(ticket.dueDate) &&
      !isClosedStatus(ticket.status) &&
      new Date(ticket.dueDate as string).getTime() < this.loadedAt()
    );
  }

  protected technicianName(ticket: MaintenanceTicket): string {
    if (!ticket.technicianId) return '';
    const raw = ticket.technician?.fullName || this.technicianNames().get(ticket.technicianId) || 'Đã giao';
    return cleanPersonName(raw);
  }

  protected readonly statusLabel = statusLabel;
  protected readonly statusColorClass = statusColorClass;
  protected readonly priorityLabel = maintenancePriorityLabel;
  protected readonly priorityColorClass = maintenancePriorityColorClass;
  protected readonly formatDate = formatVietnamDate;
}

function readonlyRange(count: number): readonly number[] {
  return Array.from({ length: count }, (_, i) => i + 1);
}
