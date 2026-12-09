import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, DestroyRef, effect, ElementRef, inject, input, signal, untracked, viewChild, WritableSignal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Marker } from 'maplibre-gl';
import { catchError, EMPTY, expand, finalize, map, merge, Observable, reduce, switchMap, tap } from 'rxjs';
import { Auth } from '../../../../core/auth/auth';
import { canAccess, ROUTE_ROLES } from '../../../../core/auth/route-access';
import { LinesApi } from '../../../../core/services/lines-api';
import { ProjectsApi } from '../../../../core/services/projects-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { RegionLookup, RegionType } from '../../../../models/assets.models';
import { ConfirmDialog } from '../../../../shared/components/confirm-dialog/confirm-dialog';
import { EntityLink, EntityLinkType } from '../../../../shared/components/entity-link/entity-link';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { createLocalGisMap, fitLocalGisBounds, isValidCoordinate, resolveLocalMapMode, setLocalGisLines } from '../../../../shared/gis/local-gis';
import { RegionAssetsApi, RegionTower } from '../../data-access/region-assets-api';

interface AssetLink { readonly id: string; readonly label: string }
interface AssetGroup { readonly title: string; readonly type: EntityLinkType; readonly items?: readonly AssetLink[]; readonly error?: string }
const PAGE_SIZE = 100;

@Component({
  selector: 'app-region-detail',
  imports: [ConfirmDialog, DecimalPipe, EntityLink, ReactiveFormsModule, RouterLink],
  templateUrl: './region-detail.html',
  styleUrl: './region-detail.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RegionDetail {
  readonly id = input.required<string>();
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly regions = inject(RegionsApi);
  private readonly lines = inject(LinesApi);
  private readonly projects = inject(ProjectsApi);
  private readonly assets = inject(RegionAssetsApi);
  private readonly canvas = viewChild<ElementRef<HTMLDivElement>>('regionMap');

  protected readonly canEdit = computed(() => canAccess(this.auth.user()?.role, ROUTE_ROLES.administration));
  protected readonly canChangeStatus = computed(() => canAccess(this.auth.user()?.role, ROUTE_ROLES.systemSettings));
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
  private readonly towers = signal<readonly RegionTower[]>([]);
  private readonly lineIds = signal<readonly string[]>([]);
  private readonly lineGroup = signal<AssetGroup>({ title: 'Đường dây', type: 'line' });
  private readonly towerGroup = signal<AssetGroup>({ title: 'Vị trí cột', type: 'tower' });
  private readonly droneGroup = signal<AssetGroup>({ title: 'Thiết bị UAV', type: 'drone' });
  private readonly projectGroup = signal<AssetGroup>({ title: 'Đợt kiểm tra', type: 'project' });
  protected readonly groups = computed(() => {
    const groups = [this.lineGroup(), this.towerGroup(), this.droneGroup()];
    if (this.canEdit()) groups.push(this.projectGroup());
    return groups;
  });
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
        this.towers.set([]);
        this.lineIds.set([]);
        this.editing.set(false);
        this.confirming.set(false);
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
      const paths = this.lineIds().map((id) => points.filter((point) => point.lineId === id && point.order !== null)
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
    const lineRequest = this.lines.listAll(id).pipe(
      tap((lines) => this.lineIds.set(lines.map((line) => line.id))),
      map((lines) => lines.map((line) => ({ id: line.id, label: line.lineCode }))),
    );
    const towerRequest = this.assets.towers(id).pipe(
      tap((towers) => this.towers.set(towers)),
      map((towers) => towers.map((tower) => ({ id: tower.id, label: tower.code }))),
    );
    const droneRequest = this.assets.drones(id).pipe(map((drones) => drones.map((drone) => ({ id: drone.id, label: drone.code }))));
    const requests = [
      this.readGroup(this.lineGroup, lineRequest), this.readGroup(this.towerGroup, towerRequest),
      this.readGroup(this.droneGroup, droneRequest),
    ];
    if (untracked(this.canEdit)) {
      const page = (number: number) => this.projects.list({ regionId: id, page: number, pageSize: PAGE_SIZE });
      requests.push(this.readGroup(this.projectGroup, page(1).pipe(
        expand(({ pagination }) => pagination.page < pagination.totalPages ? page(pagination.page + 1) : EMPTY),
        reduce((items, result) => [...items, ...result.items.map((project) => ({ id: project.id, label: project.projectCode }))], [] as AssetLink[]),
      )));
    }
    return merge(...requests);
  }

  private readGroup(group: WritableSignal<AssetGroup>, request: Observable<readonly AssetLink[]>): Observable<readonly AssetLink[]> {
    group.update(({ title, type }) => ({ title, type }));
    return request.pipe(
      tap((items) => group.update((state) => ({ ...state, items }))),
      catchError((error: unknown) => {
        group.update((state) => ({ ...state, error: describeHttpError(error, 'Không thể tải danh sách.') }));
        return EMPTY;
      }),
    );
  }
}
