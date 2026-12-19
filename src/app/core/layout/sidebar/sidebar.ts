import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  ElementRef,
  inject,
  input,
  output,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { Auth } from '../../auth/auth';
import { canAccess, ROUTE_ROLES } from '../../auth/route-access';
import { roleFamily, RoleFamily } from '../../auth/roles';

export interface NavLinkItem {
  readonly kind?: 'link';
  readonly path: string;
  readonly icon: string;
  readonly label: string;
  readonly exact?: boolean;
  readonly roles?: readonly string[];
}

export interface NavGroupItem {
  readonly kind: 'group';
  readonly id: string;
  readonly label: string;
  readonly items: readonly NavLinkItem[];
}

export type NavEntry = NavLinkItem | NavGroupItem;

const AI_REVIEW_PATH = '/ai-review';

const CANONICAL_NAV: readonly NavEntry[] = [
  { kind: 'link', path: '/dashboard', icon: 'dashboard', label: 'Trang chủ' },
  { kind: 'link', path: '/gis', icon: 'environment', label: 'Bản đồ GIS', roles: ROUTE_ROLES.gis },
  {
    kind: 'group',
    id: 'assets',
    label: 'Tài sản',
    items: [
      {
        path: '/admin/regions',
        icon: 'environment',
        label: 'Khu vực quản lý',
        roles: ROUTE_ROLES.systemSettings,
      },
      {
        path: '/lines',
        icon: 'branches',
        label: 'Đường dây',
        roles: ROUTE_ROLES.lineManagement,
      },
      { path: '/towers', icon: 'thunderbolt', label: 'Vị trí cột' },
      { path: '/spans', icon: 'swap', label: 'Khoảng cột' },
      { path: '/drones', icon: 'rocket', label: 'Thiết bị UAV' },
    ],
  },
  {
    kind: 'group',
    id: 'inspection',
    label: 'Kiểm tra',
    items: [
      {
        path: '/projects',
        icon: 'fund-projection-screen',
        label: 'Đợt kiểm tra',
        roles: ROUTE_ROLES.projects,
      },
      {
        path: '/pre-mission',
        icon: 'file-protect',
        label: 'Kiểm tra tiền bay',
        roles: ROUTE_ROLES.preMission,
      },
      { path: '/missions', icon: 'appstore', label: 'Nhiệm vụ bay' },
    ],
  },
  {
    kind: 'group',
    id: 'defects-maintenance',
    label: 'Khiếm khuyết & Bảo trì',
    items: [
      {
        path: AI_REVIEW_PATH,
        icon: 'audit',
        label: 'Thẩm định khiếm khuyết',
        roles: ROUTE_ROLES.aiReview,
      },
      {
        path: '/field-reports',
        icon: 'warning',
        label: 'Báo lỗi hiện trường',
        roles: ROUTE_ROLES.fieldReports,
      },
      {
        path: '/maintenance',
        icon: 'tool',
        label: 'Phiếu bảo trì',
        roles: ROUTE_ROLES.maintenance,
      },
    ],
  },
  {
    kind: 'link',
    path: '/reports',
    icon: 'file-text',
    label: 'Báo cáo',
    roles: ROUTE_ROLES.reports,
  },
  {
    kind: 'group',
    id: 'admin',
    label: 'Quản trị',
    items: [
      {
        path: '/admin/users',
        icon: 'team',
        label: 'Người dùng & Phân quyền',
        roles: ROUTE_ROLES.systemSettings,
      },
    ],
  },
];

/** Extra links shown in the mobile drawer: only pages that exist and that the role may open. */
export const SECONDARY_LINKS: Record<RoleFamily, readonly NavLinkItem[]> = {
  admin: [
    { path: '/system/audit-logs', icon: 'history', label: 'Nhật ký hệ thống' },
    { path: '/system/settings', icon: 'setting', label: 'Cấu hình hệ thống' },
  ],
  manager: [
    { path: '/system/audit-logs', icon: 'history', label: 'Nhật ký hệ thống' },
  ],
  inspector: [],
  analyst: [],
  technician: [],
  other: [],
};

@Component({
  selector: 'app-sidebar',
  host: {
    style: 'display: contents',
    '(document:click)': 'onDocumentClick($event)',
    '(document:keydown.escape)': 'onEscape()',
  },
  imports: [RouterLink, RouterLinkActive],
  templateUrl: './sidebar.html',
  styleUrl: './sidebar.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Sidebar {
  private readonly auth = inject(Auth);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  readonly open = input(false);
  readonly closed = output<void>();

  protected readonly openGroupId = signal<string | null>(null);
  private readonly currentUrl = signal(this.router.url ?? '');
  protected readonly family = computed(() => roleFamily(this.auth.user()?.role));

  protected readonly navEntries = computed<readonly NavEntry[]>(() => {
    const role = this.auth.user()?.role;
    const entries: NavEntry[] = [];
    for (const entry of CANONICAL_NAV) {
      if (entry.kind === 'group') {
        const items = entry.items.filter((item) => !item.roles || canAccess(role, item.roles));
        if (items.length > 0) entries.push({ ...entry, items });
        continue;
      }
      if (!entry.roles || canAccess(role, entry.roles)) entries.push(entry);
    }
    return entries;
  });

  protected readonly secondaryLinks = computed<readonly NavLinkItem[]>(
    () => SECONDARY_LINKS[this.family()],
  );

  constructor() {
    this.router.events
      ?.pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe((event) => {
        this.currentUrl.set(event.urlAfterRedirects);
        this.openGroupId.set(null);
      });
  }

  protected isGroupActive(group: NavGroupItem): boolean {
    const url = this.currentUrl();
    return group.items.some(
      (item) => url === item.path || url.startsWith(`${item.path}/`) || url.startsWith(`${item.path}?`),
    );
  }

  protected toggleGroup(groupId: string): void {
    this.openGroupId.update((current) => (current === groupId ? null : groupId));
  }

  protected onTriggerKeydown(groupId: string, event: KeyboardEvent): void {
    if (event.key === 'Enter' || event.key === ' ' || event.key === 'ArrowDown') {
      event.preventDefault();
      this.openGroupId.set(groupId);
      this.focusMenuItem(groupId, 0);
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      this.openGroupId.set(groupId);
      this.focusMenuItem(groupId, -1);
    }
  }

  protected onMenuKeydown(groupId: string, event: KeyboardEvent): void {
    const items = this.menuItemElements(groupId);
    if (items.length === 0) return;
    const currentIndex = items.findIndex((item) => item === document.activeElement);
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      items[(currentIndex + 1) % items.length]?.focus();
      return;
    }
    if (event.key === 'ArrowUp') {
      event.preventDefault();
      items[(currentIndex - 1 + items.length) % items.length]?.focus();
      return;
    }
    if (event.key === 'Home') {
      event.preventDefault();
      items[0]?.focus();
      return;
    }
    if (event.key === 'End') {
      event.preventDefault();
      items[items.length - 1]?.focus();
    }
  }

  protected onDocumentClick(event: Event): void {
    const target = event.target;
    if (!(target instanceof Element) || !this.openGroupId()) return;
    if (!target.closest('.app-nav-dropdown')) {
      this.openGroupId.set(null);
    }
  }

  protected onEscape(): void {
    const activeGroup = this.openGroupId();
    if (!activeGroup) return;
    this.openGroupId.set(null);
    const trigger = this.host.nativeElement.querySelector<HTMLButtonElement>(
      `.app-nav-dropdown[data-group="${activeGroup}"] .app-nav-dropdown-trigger`,
    );
    trigger?.focus();
  }

  protected closeAll(): void {
    this.openGroupId.set(null);
    this.closed.emit();
  }

  private menuItemElements(groupId: string): HTMLAnchorElement[] {
    return Array.from(
      this.host.nativeElement.querySelectorAll<HTMLAnchorElement>(
        `.app-nav-dropdown[data-group="${groupId}"] [role="menuitem"]`,
      ),
    );
  }

  private focusMenuItem(groupId: string, index: number): void {
    queueMicrotask(() => {
      const items = this.menuItemElements(groupId);
      if (items.length === 0) return;
      const target = index < 0 ? items[items.length - 1] : items[index];
      target?.focus();
    });
  }
}
