import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { RegionsApi } from '../../features/towers/data-access/regions-api';
import { UsersApi } from '../../features/users/data-access/users-api';
import { isLevel1RegionType } from '../../models/assets.models';
import { describeHttpError } from '../../shared/errors/business-error-messages';
import { Auth } from '../auth/auth';
import { isAdminRole } from '../auth/roles';
import { ToastService } from '../toast/toast.service';

/** A selectable working area in the header. After ERD v2.2 these are the regions from GET /regions. */
export interface FacilityItem {
  readonly id: string;
  readonly name: string;
  readonly code?: string;
}

const STORAGE_KEY = 'uavpms.selectedFacilityId';

/** Always-present first entry so the header never renders an empty selection. */
export const ALL_REGIONS: FacilityItem = { id: 'all', name: 'Tất cả khu vực' };

@Injectable({
  providedIn: 'root',
})
export class FacilityStore {
  private readonly regionsApi = inject(RegionsApi);
  private readonly usersApi = inject(UsersApi, { optional: true });
  private readonly auth = inject(Auth, { optional: true });
  private readonly toast = inject(ToastService);

  readonly facilities = signal<readonly FacilityItem[]>([ALL_REGIONS]);
  readonly selectedFacilityId = signal<string>(readStoredId());
  readonly error = signal('');

  readonly selectedFacility = computed(() => {
    const list = this.facilities();
    const id = this.selectedFacilityId();
    return list.find((f) => f.id === id) ?? list[0] ?? ALL_REGIONS;
  });

  readonly currentFacilityName = computed(() => this.selectedFacility().name);

  constructor() {
    if (this.auth) {
      effect(() => {
        const authenticated = this.isUserAuthenticated();
        const user = this.auth?.user?.();
        if (!authenticated || !user) {
          this.facilities.set([ALL_REGIONS]);
          this.error.set('');
          return;
        }
        untracked(() => this.loadFacilities());
      });
    }
  }

  private isUserAuthenticated(): boolean {
    if (!this.auth) return false;
    if (typeof this.auth.isAuthenticated === 'function') {
      return this.auth.isAuthenticated();
    }
    return Boolean(this.auth.user?.());
  }

  loadFacilities(): void {
    if (!this.isUserAuthenticated()) return;
    this.error.set('');

    this.regionsApi.getAll().subscribe({
      next: (regions) => {
        const items = regions
          .filter((region) => !isLevel1RegionType(region.type))
          .map((region): FacilityItem => ({
            id: region.id,
            name: region.name.toUpperCase(),
            code: region.code,
          }));
        const user = this.auth?.user();

        if (!user || isAdminRole(user.role) || !this.usersApi) {
          this.facilities.set([ALL_REGIONS, ...items]);
          this.ensureValidSelection();
          return;
        }

        // Đọc phạm vi địa lý thật từ API; không che lỗi 403/500 bằng cache cục bộ.
        this.usersApi.getGeographicScopes(user.id).subscribe({
          next: (scopes) => {
            if (scopes.regions && scopes.regions.length > 0) {
              const assignedIds = new Set(
                scopes.regions.map((r: { regionId?: string; id?: string }) => r.regionId || r.id),
              );
              const filtered = items.filter((item) => assignedIds.has(item.id));

              if (filtered.length === 1) {
                this.facilities.set(filtered);
                this.selectedFacilityId.set(filtered[0].id);
              } else if (filtered.length > 1) {
                this.facilities.set([ALL_REGIONS, ...filtered]);
                this.ensureValidSelection();
              } else {
                const scopeItems: FacilityItem[] = scopes.regions
                  .filter((r: { type?: string }) => !isLevel1RegionType(r.type))
                  .map((r: { regionId?: string; id?: string; name?: string; code?: string }) => ({
                    id: String(r.regionId || r.id),
                    name: String(r.name || 'KHU VỰC').toUpperCase(),
                    code: r.code,
                  }));
                const nextFacilities =
                  scopeItems.length === 1 ? scopeItems : [ALL_REGIONS, ...scopeItems];
                this.facilities.set(nextFacilities);
                this.ensureValidSelection();
              }
            } else {
              this.facilities.set([ALL_REGIONS, ...items]);
              this.ensureValidSelection();
            }
          },
          error: (err: unknown) => {
            const msg = describeHttpError(err, 'Không thể tải phạm vi khu vực được phân quyền.');
            this.error.set(msg);
            this.toast.error(msg);
          },
        });
      },
      error: (err: unknown) => {
        const msg = describeHttpError(err, 'Không thể tải danh sách khu vực.');
        this.error.set(msg);
        this.toast.error(msg);
      },
    });
  }

  private ensureValidSelection(): void {
    const list = this.facilities();
    if (!list.some((item) => item.id === this.selectedFacilityId())) {
      this.selectedFacilityId.set(list[0]?.id || ALL_REGIONS.id);
    }
  }

  selectFacility(facility: FacilityItem): void {
    this.selectedFacilityId.set(facility.id);
    try {
      localStorage.setItem(STORAGE_KEY, facility.id);
    } catch {
      // ignore storage access restrictions if any
    }
  }
}

const readStoredId = (): string => {
  try {
    return localStorage.getItem(STORAGE_KEY) || ALL_REGIONS.id;
  } catch {
    return ALL_REGIONS.id;
  }
};
