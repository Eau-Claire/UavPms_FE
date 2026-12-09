import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  effect,
  ElementRef,
  inject,
  InjectionToken,
  input,
  OnDestroy,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterLink } from '@angular/router';
import { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { finalize, map, of, Subscription, switchMap, tap } from 'rxjs';
import { LinesApi } from '../../../../core/services/lines-api';
import { RegionsApi } from '../../../../core/services/regions-api';
import { ToastService } from '../../../../core/toast/toast.service';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectDetail, ProjectUpsertRequest } from '../../../../models/projects.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { DateInput, parseDisplayDateToIso } from '../../../../shared/components/date-input/date-input';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import {
  buildLocalGisStyle,
  createLocalGisMap,
  DEFAULT_LOCAL_MAP_CENTER,
  DEFAULT_LOCAL_MAP_ZOOM,
  filterValidCoordinates,
  fitLocalGisBounds,
  LocalMapMode,
  resolveLocalMapMode,
  setLocalGisLines,
} from '../../../../shared/gis/local-gis';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import { formatVietnamDate, parseDateInputToIso } from '../../../../shared/utils';
import { parseVietnameseDateToIso } from '../../../../shared/utils/date-utils';
import { canEditProject, projectStatusLabel } from '../../data-access/project-labels';
import { ProjectsApi } from '../../data-access/projects-api';
import {
  ProjectScopeApi,
  ProjectScopeSpan,
  ProjectScopeTower,
} from '../../data-access/project-scope-api';

type ProjectFormControl =
  | 'projectCode'
  | 'name'
  | 'regionId'
  | 'startDate'
  | 'endDate'
  | 'description';

const MAX_PROJECT_CODE_LENGTH = 50;
const MAX_PROJECT_NAME_LENGTH = 200;
const MAX_PROJECT_DESCRIPTION_LENGTH = 1000;
const SCOPE_SOURCE_ID = 'project-scope-spans';
const SELECTED_LINE_COLOR = '#7c3aed';
const UNSELECTED_LINE_COLOR = '#cbd5e1';
const FIT_PADDING_PX = 40;
const FIT_MAX_ZOOM = 16;
const GESTURE_HINT_DURATION_MS = 1800;

const toDateInput = (iso: string | null): string => parseDisplayDateToIso(formatVietnamDate(iso));

const setsEqual = (a: ReadonlySet<string>, b: ReadonlySet<string>): boolean =>
  a.size === b.size && [...a].every((item) => b.has(item));

const CODE_SUFFIX_ALPHABET = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const CODE_SUFFIX_LENGTH = 4;

function suggestProjectCode(): string {
  const today = new Date();
  const month = String(today.getMonth() + 1).padStart(2, '0');
  const day = String(today.getDate()).padStart(2, '0');
  const suffix = Array.from({ length: CODE_SUFFIX_LENGTH }, () => {
    const index = Math.floor(Math.random() * CODE_SUFFIX_ALPHABET.length);
    return CODE_SUFFIX_ALPHABET.charAt(index);
  }).join('');
  return `DKT-${today.getFullYear()}${month}${day}-${suffix}`;
}

export const PROJECT_SCOPE_MAP_FACTORY = new InjectionToken<typeof createLocalGisMap>(
  'PROJECT_SCOPE_MAP_FACTORY',
  { providedIn: 'root', factory: () => createLocalGisMap },
);

/**
 * Trang chuyên dụng Tạo mới (`/projects/new`) & Chỉnh sửa (`/projects/:id/edit`) Đợt kiểm tra.
 * Bố cục 2 cột: Form thông tin + chọn Đường dây bên trái; Bản đồ phạm vi Local PMTiles bên phải.
 */
@Component({
  selector: 'app-project-form',
  imports: [ReactiveFormsModule, RouterLink, DateInput, FeedbackToast, DataState],
  templateUrl: './project-form.html',
  styleUrl: './project-form.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectForm implements AfterViewInit, OnDestroy {
  private readonly fb = inject(FormBuilder);
  private readonly api = inject(ProjectsApi);
  private readonly scopeApi = inject(ProjectScopeApi);
  private readonly regionsApi = inject(RegionsApi);
  private readonly linesApi = inject(LinesApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private readonly mapFactory = inject(PROJECT_SCOPE_MAP_FACTORY);

  readonly id = input<string | undefined>(undefined);
  private readonly mapContainer = viewChild<ElementRef<HTMLDivElement>>('scopeMapContainer');

  private map: MapLibreMap | null = null;
  private markers: Marker[] = [];
  private resizeObserver: ResizeObserver | null = null;
  private mapTimers: ReturnType<typeof setTimeout>[] = [];
  private gestureHintTimer: ReturnType<typeof setTimeout> | null = null;
  private appliedMapMode: LocalMapMode = 'pmtiles';
  private scopeSub?: Subscription;
  private detailSub?: Subscription;
  private initialLineIds = new Set<string>();

  protected readonly maxCode = MAX_PROJECT_CODE_LENGTH;
  protected readonly maxName = MAX_PROJECT_NAME_LENGTH;
  protected readonly maxDescription = MAX_PROJECT_DESCRIPTION_LENGTH;
  protected readonly statusLabel = projectStatusLabel;
  protected readonly gestureHintVisible = signal(false);

  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly lines = signal<readonly TransmissionLineSummary[]>([]);
  protected readonly lookupError = signal('');

  protected readonly detailLoading = signal(false);
  protected readonly detailError = signal('');
  protected readonly editDetail = signal<InspectionProjectDetail | null>(null);

  protected readonly scopeLoading = signal(false);
  protected readonly scopeError = signal('');
  protected readonly scopeTowers = signal<readonly ProjectScopeTower[]>([]);
  protected readonly scopeSpans = signal<readonly ProjectScopeSpan[]>([]);
  protected readonly selectedLineIds = signal<readonly string[]>([]);
  protected readonly mapMode = signal<LocalMapMode>('pmtiles');

  protected readonly busy = signal(false);
  protected readonly submitError = signal('');
  protected readonly dateRangeInvalid = signal(false);

  protected readonly form = this.fb.group({
    projectCode: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.maxLength(MAX_PROJECT_CODE_LENGTH),
    ]),
    name: this.fb.nonNullable.control('', [
      Validators.required,
      Validators.maxLength(MAX_PROJECT_NAME_LENGTH),
    ]),
    regionId: this.fb.nonNullable.control('', Validators.required),
    startDate: this.fb.nonNullable.control('', Validators.required),
    endDate: this.fb.nonNullable.control('', Validators.required),
    description: this.fb.nonNullable.control('', Validators.maxLength(MAX_PROJECT_DESCRIPTION_LENGTH)),
  });

  private readonly regionId = toSignal(this.form.controls.regionId.valueChanges, { initialValue: '' });

  private readonly savedDraftId = signal<string | null>(null);
  protected readonly isEdit = computed(() => Boolean(this.id()));
  protected readonly draftMode = computed(() => !this.isEdit() || this.editDetail()?.project.status === 'Draft');
  protected readonly showDraftStatus = computed(() => this.draftMode() && Boolean(this.id() || this.savedDraftId()));
  protected readonly canEdit = computed(() => {
    const detail = this.editDetail();
    return !this.isEdit() || Boolean(detail && canEditProject(detail.project.status));
  });
  protected readonly regionLocked = computed(() => {
    const detail = this.editDetail();
    if (!detail) return false;
    return (
      detail.project.status === 'Active' ||
      detail.towers.length > 0 ||
      detail.missions.length > 0
    );
  });

  protected readonly activeProject = computed(() => {
    const project = this.editDetail()?.project;
    return project?.status === 'Active' ? project : null;
  });
  protected readonly minEndDate = computed(() => toDateInput(this.activeProject()?.endDate ?? null));
  protected readonly endBeforeSaved = signal(false);

  protected lineLocked(id: string): boolean {
    return !!this.activeProject() && this.initialLineIds.has(id);
  }

  protected readonly selectedLineSet = computed(() => new Set(this.selectedLineIds()));

  protected readonly regionLines = computed(() => {
    const regionId = this.regionId() || this.editDetail()?.project.regionId || '';
    if (!regionId) return [];
    return this.lines()
      .filter((line) => line.regionId === regionId)
      .sort((a, b) => a.lineCode.localeCompare(b.lineCode, 'vi', { numeric: true }));
  });

  protected readonly selectedTowerCount = computed(() => {
    let count = 0;
    for (const line of this.regionLines()) {
      if (!this.selectedLineSet().has(line.id)) continue;
      if (line.towerCount === null) return null;
      count += line.towerCount;
    }
    return count;
  });

  constructor() {
    this.loadLookups();
    effect(() => {
      const id = this.id();
      untracked(() => this.initializeMode(id));
    });
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnDestroy(): void {
    this.scopeSub?.unsubscribe();
    this.detailSub?.unsubscribe();
    this.cleanupMap();
  }

  protected loadLookups(): void {
    this.lookupError.set('');
    const onError = (error: unknown) =>
      this.lookupError.set(describeHttpError(error, 'Không thể tải danh sách khu vực hoặc đường dây.'));
    this.regionsApi
      .getAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (regions) => this.regions.set(regions), error: onError });
    this.linesApi
      .listAll()
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({ next: (lines) => this.lines.set(lines), error: onError });
  }

  protected reloadDetail(): void {
    const id = this.id();
    if (id) this.loadProjectDetail(id);
  }

  protected reloadScope(): void {
    const regionId = this.form.controls.regionId.getRawValue();
    if (regionId) this.loadRegionScope(regionId);
  }

  protected onRegionSelect(event: Event): void {
    const regionId = (event.target as HTMLSelectElement | null)?.value ?? '';
    this.selectedLineIds.set([]);
    this.loadRegionScope(regionId);
  }

  protected toggleLine(lineId: string, event: Event): void {
    if (this.lineLocked(lineId)) return;
    const checked = (event.target as HTMLInputElement | null)?.checked ?? false;
    const next = new Set(this.selectedLineIds());
    if (checked) next.add(lineId);
    else next.delete(lineId);
    this.selectedLineIds.set([...next]);
    this.renderMap();
  }

  protected selectAllLines(): void {
    const locked = [...this.initialLineIds].filter((id) => this.lineLocked(id));
    this.selectedLineIds.set([...new Set([...locked, ...this.regionLines().map((line) => line.id)])]);
    this.renderMap();
  }

  protected clearSelection(): void {
    this.selectedLineIds.set([...this.initialLineIds].filter((id) => this.lineLocked(id)));
    this.renderMap();
  }

  protected refreshMap(): void {
    if (!this.map) {
      this.initMap();
      return;
    }
    this.scheduleMapTask(() => {
      this.map?.resize();
      this.fitMapToBounds();
    }, 50);
  }

  protected hasError(control: ProjectFormControl): boolean {
    const target = this.form.controls[control];
    return target.invalid && (target.touched || target.dirty);
  }

  protected onFormEnter(event: Event): void {
    const tag = (event.target as HTMLElement | null)?.tagName.toUpperCase();
    if (tag === 'INPUT' || tag === 'SELECT') event.preventDefault();
  }

  protected submit(activate = true): void {
    if (this.busy() || !this.canEdit()) return;
    this.dateRangeInvalid.set(false);
    this.endBeforeSaved.set(false);
    this.submitError.set('');
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }

    const raw = this.form.getRawValue();
    const active = this.activeProject();
    const endDay = parseVietnameseDateToIso(raw.endDate);
    const minEndDate = this.minEndDate();
    this.endBeforeSaved.set(!!active && !!endDay && endDay < minEndDate);
    if (this.endBeforeSaved()) return;

    const startDate = active ? active.startDate : parseDateInputToIso(raw.startDate, 'start');
    let endDate = parseDateInputToIso(raw.endDate, 'end');
    if (active && endDay) {
      endDate = endDay === minEndDate
        ? active.endDate
        : new Date(`${endDay}T23:59:59.999+07:00`).toISOString();
    }
    if (!startDate || !endDate || startDate >= endDate) {
      this.dateRangeInvalid.set(true);
      return;
    }

    const basePayload = {
      projectCode: active?.projectCode ?? raw.projectCode.trim(),
      name: raw.name.trim(),
      description: raw.description.trim() || undefined,
      regionId: active?.regionId ?? raw.regionId,
      startDate,
      endDate,
    };

    const projectId = this.id() || this.savedDraftId();
    const activateDraft = activate && this.draftMode();
    const draftOnly = !activate && this.draftMode();
    const selectedLines = this.selectedLineIds();
    this.busy.set(true);

    const saved = projectId
      ? this.saveExisting(projectId, basePayload)
      : this.api.create({ ...basePayload, transmissionLineIds: selectedLines }).pipe(
          tap((created) => {
            this.savedDraftId.set(created.id);
            this.initialLineIds = new Set(selectedLines);
            if ((created.totalScopeTowerCount ?? 0) > 0) {
              this.form.controls.regionId.disable({ emitEvent: false });
            }
          }),
          map((created) => created.id),
        );

    saved.pipe(
      switchMap((id) => {
        if (!activateDraft) return of(id);
        return this.api.activate(id).pipe(map(() => id));
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: (id) => {
        if (draftOnly) {
          this.toast.success('Đã lưu bản nháp đợt kiểm tra.');
          return;
        }
        const message = activateDraft ? 'Đã tạo đợt kiểm tra mới.' : 'Đã cập nhật đợt kiểm tra.';
        this.toast.success(message);
        void this.router.navigate(['/projects', id]);
      },
      error: (error: unknown) => this.showSubmitError(error, 'Không thể lưu đợt kiểm tra.'),
    });
  }

  private saveExisting(projectId: string, basePayload: ProjectUpsertRequest) {
    const activeDetail = this.activeProject() ? this.editDetail() : null;
    const transmissionLineIds = this.selectedLineIds().filter((id) => !this.lineLocked(id));
    const scope = activeDetail
      ? { transmissionLineIds, towerIds: activeDetail.towers.map((tower) => tower.towerId) }
      : { transmissionLineIds };
    const lineIds = this.selectedLineSet();
    const scopeChanged = !setsEqual(this.initialLineIds, lineIds);
    return this.api.update(projectId, basePayload).pipe(
      switchMap(() => scopeChanged ? this.api.updateTowers(projectId, scope) : of(null)),
      tap(() => { this.initialLineIds = new Set(lineIds); }),
      map(() => projectId),
    );
  }

  private showSubmitError(error: unknown, fallback: string): void {
    const message = describeHttpError(error, fallback);
    this.submitError.set(message);
    this.toast.error(message);
  }

  private initializeMode(projectId: string | undefined): void {
    this.detailSub?.unsubscribe();
    this.scopeSub?.unsubscribe();
    this.editDetail.set(null);
    this.savedDraftId.set(null);
    this.detailError.set('');
    this.submitError.set('');
    this.scopeError.set('');
    this.dateRangeInvalid.set(false);
    this.initialLineIds = new Set<string>();
    this.selectedLineIds.set([]);
    this.scopeTowers.set([]);
    this.scopeSpans.set([]);
    this.form.controls.regionId.enable({ emitEvent: false });
    this.form.controls.projectCode.enable({ emitEvent: false });
    this.form.controls.startDate.enable({ emitEvent: false });
    this.endBeforeSaved.set(false);

    if (!projectId) {
      this.detailLoading.set(false);
      this.form.reset({
        projectCode: suggestProjectCode(),
        name: '',
        regionId: '',
        startDate: '',
        endDate: '',
        description: '',
      });
      this.renderMap(true);
      return;
    }

    this.loadProjectDetail(projectId);
  }

  private loadProjectDetail(projectId: string): void {
    this.detailSub?.unsubscribe();
    this.detailLoading.set(true);
    this.detailError.set('');
    this.detailSub = this.api
      .get(projectId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.detailLoading.set(false)),
      )
      .subscribe({
        next: (detail) => {
          this.editDetail.set(detail);
          this.form.reset({
            projectCode: detail.project.projectCode,
            name: detail.project.name,
            regionId: detail.project.regionId,
            startDate: toDateInput(detail.project.startDate),
            endDate: toDateInput(detail.project.endDate),
            description: detail.project.description ?? '',
          });
          if (this.activeProject()) {
            this.form.controls.projectCode.disable({ emitEvent: false });
            this.form.controls.startDate.disable({ emitEvent: false });
          }
          if (this.regionLocked()) {
            this.form.controls.regionId.disable({ emitEvent: false });
          } else {
            this.form.controls.regionId.enable({ emitEvent: false });
          }
          const lineIds = detail.towers.map((tower) => tower.transmissionLineId);
          this.initialLineIds = new Set(lineIds.filter((id): id is string => Boolean(id)));
          this.selectedLineIds.set([...this.initialLineIds]);
          this.loadRegionScope(detail.project.regionId);
        },
        error: (error: unknown) =>
          this.detailError.set(describeHttpError(error, 'Không thể tải chi tiết đợt kiểm tra.')),
      });
  }

  private loadRegionScope(regionId: string): void {
    this.scopeSub?.unsubscribe();
    this.scopeError.set('');
    this.scopeTowers.set([]);
    this.scopeSpans.set([]);
    if (!regionId) {
      this.scopeLoading.set(false);
      this.renderMap(true);
      return;
    }
    this.scopeLoading.set(true);
    this.scopeSub = this.scopeApi
      .getRegionScope(regionId)
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.scopeLoading.set(false)),
      )
      .subscribe({
        next: (snapshot) => {
          this.scopeTowers.set(snapshot.towers);
          this.scopeSpans.set(snapshot.spans);
          this.scheduleMapTask(() => {
            if (!this.map) {
              this.initMap();
              return;
            }
            this.map.resize();
            this.renderMap(true);
          }, 80);
        },
        error: (error: unknown) =>
          this.scopeError.set(describeHttpError(error, 'Không thể tải bản đồ đường dây và vị trí cột.')),
      });
  }

  // ── Bản đồ Local-only PMTiles ────────────────────────────────────────────

  private initMap(): void {
    const container = this.mapContainer()?.nativeElement;
    if (!container) return;
    this.cleanupMap();

    const validTowers = this.validTowers();
    const initialMode = resolveLocalMapMode(
      validTowers.map((tower) => ({ latitude: tower.latitude, longitude: tower.longitude })),
      this.mapMode(),
    );
    this.mapMode.set(initialMode);
    this.appliedMapMode = initialMode;

    const map = this.mapFactory(container, {
      mode: initialMode,
      basemapVariant: 'light',
      center: DEFAULT_LOCAL_MAP_CENTER,
      zoom: DEFAULT_LOCAL_MAP_ZOOM,
      onFallbackToSchematic: () => this.handleSchematicFallback(),
    });
    if (!map) return;

    this.map = map;
    map.cooperativeGestures?.enable();
    map.on('cooperativegestureprevented', () => this.showGestureHint());
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.map?.resize());
      this.resizeObserver.observe(container);
    }

    this.scheduleMapTask(() => {
      this.map?.resize();
      this.renderMap(true);
    }, 80);
  }

  private renderMap(fit = false): void {
    const validTowers = this.validTowers();
    const resolvedMode = resolveLocalMapMode(
      validTowers.map((tower) => ({ latitude: tower.latitude, longitude: tower.longitude })),
      this.mapMode(),
    );
    if (resolvedMode !== this.mapMode()) this.mapMode.set(resolvedMode);

    const map = this.map;
    if (!map) return;

    this.applyMapMode(resolvedMode);
    this.renderSpanLines(map);
    this.renderTowerMarkers(map, validTowers);
    if (fit) this.fitMapToBounds();
  }

  private renderSpanLines(map: MapLibreMap): void {
    const activeLines = this.selectedLineSet();
    const spans = this.scopeSpans();
    const paths = spans.map((span) => span.coordinates);
    const featureColors = spans.map((span) =>
      activeLines.has(span.transmissionLineId) ? SELECTED_LINE_COLOR : UNSELECTED_LINE_COLOR,
    );
    setLocalGisLines(map, paths, {
      sourceId: SCOPE_SOURCE_ID,
      featureColors,
      width: 3,
    });
  }

  private renderTowerMarkers(map: MapLibreMap, validTowers: readonly ProjectScopeTower[]): void {
    this.clearMarkers();
    for (const tower of validTowers) {
      const isSelected = this.isTowerInSelectedScope(tower);
      const element = this.createTowerMarkerElement(tower, isSelected);
      const marker = new Marker({ element })
        .setLngLat([tower.longitude, tower.latitude])
        .addTo(map);
      this.markers.push(marker);
    }
  }

  private createTowerMarkerElement(tower: ProjectScopeTower, isSelected: boolean): HTMLSpanElement {
    const marker = document.createElement('span');
    marker.title = tower.towerCode;
    marker.setAttribute('aria-hidden', 'true');
    marker.className = isSelected ? 'project-map-dot is-selected' : 'project-map-dot';
    return marker;
  }

  private isTowerInSelectedScope(tower: ProjectScopeTower): boolean {
    const lineId = tower.transmissionLineId;
    return lineId !== null && this.selectedLineSet().has(lineId);
  }

  private validTowers(): ProjectScopeTower[] {
    return filterValidCoordinates(this.scopeTowers(), (tower) => ({
      latitude: tower.latitude,
      longitude: tower.longitude,
    }));
  }

  private fitMapToBounds(): void {
    if (!this.map) return;
    const valid = this.validTowers();
    if (!valid.length) {
      fitLocalGisBounds(this.map, [], FIT_PADDING_PX, FIT_MAX_ZOOM);
      return;
    }
    const selectedCoords = valid.filter((tower) => this.isTowerInSelectedScope(tower));
    const target = selectedCoords.length ? selectedCoords : valid;
    fitLocalGisBounds(
      this.map,
      target.map((tower): [number, number] => [tower.longitude, tower.latitude]),
      FIT_PADDING_PX,
      FIT_MAX_ZOOM,
    );
  }

  private applyMapMode(mode: LocalMapMode): void {
    if (!this.map || this.appliedMapMode === mode) return;
    this.appliedMapMode = mode;
    this.map.setStyle(buildLocalGisStyle(mode, 'light'));
  }

  private handleSchematicFallback(): void {
    this.appliedMapMode = 'schematic';
    this.mapMode.set('schematic');
    if (this.map) this.renderSpanLines(this.map);
  }

  private clearMarkers(): void {
    for (const marker of this.markers) marker.remove();
    this.markers = [];
  }

  private scheduleMapTask(task: () => void, delayMs: number): void {
    const timer = setTimeout(() => {
      this.mapTimers = this.mapTimers.filter((id) => id !== timer);
      task();
    }, delayMs);
    this.mapTimers.push(timer);
  }

  private showGestureHint(): void {
    this.gestureHintVisible.set(true);
    if (this.gestureHintTimer !== null) clearTimeout(this.gestureHintTimer);
    this.gestureHintTimer = setTimeout(() => {
      this.gestureHintTimer = null;
      this.gestureHintVisible.set(false);
    }, GESTURE_HINT_DURATION_MS);
  }

  private cleanupMap(): void {
    for (const timer of this.mapTimers) clearTimeout(timer);
    this.mapTimers = [];
    if (this.gestureHintTimer !== null) {
      clearTimeout(this.gestureHintTimer);
      this.gestureHintTimer = null;
    }
    this.gestureHintVisible.set(false);
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearMarkers();
    if (!this.map) return;
    try {
      this.map.remove();
    } catch {
      // Bỏ qua nếu bản đồ đã bị hủy
    }
    this.map = null;
  }
}
