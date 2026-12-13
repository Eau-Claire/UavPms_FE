import { ToastService, toastActionKey } from '../../../../core/toast/toast.service';
import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  OnDestroy,
  computed,
  inject,
  Injector,
  signal,
  viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { AbstractControl, FormBuilder, ReactiveFormsModule, ValidationErrors, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { Map as MapLibreMap, Marker } from 'maplibre-gl';
import { finalize, map, Observable, of, Subscription, switchMap } from 'rxjs';
import { InspectionProjectSummary, ProjectLineSummary, ProjectTower } from '../../../../models/projects.models';
import { AssessmentTowerOption, PreMissionAssessment } from '../../../../models/pre-mission.models';
import { LinesApi } from '../../../../core/services/lines-api';
import { SpanSummary } from '../../../../models/lines.models';
import { renderSpanRoute, selectedSpans } from '../../../../shared/gis/span-route';
import { ProjectsApi } from '../../../../core/services/projects-api';
import { MissionTargetSelection } from '../../../missions/data-access/mission-target-selection';
import { isValidGuid, PreMissionApi } from '../../data-access/pre-mission-api';
import { DateInput } from '../../../../shared/components/date-input/date-input';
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
} from '../../../../shared/gis/local-gis';
import { IdempotencyKeyTracker } from '../../../../shared/idempotency/idempotency-key';
import {
  CONTIGUOUS_TOWER_RANGE_ERROR,
  isContiguousTowerRange,
  toggleContiguousTower,
} from '../../../../shared/utils';
import { formatVietnamDate, formatVietnamDateTimeLocalInput, parseVietnamDateTimeToIso } from '../../../../shared/utils/date-format.util';
import { parseVietnameseDateToIso } from '../../../../shared/utils/date-utils';

const QUOTA_FIELDS = ['inspectorCount', 'analystCount', 'technicianCount', 'maxDronesLimit'] as const;
type QuotaField = typeof QUOTA_FIELDS[number];
const positiveQuota = (value: number | null | undefined): number =>
  value != null && Number.isFinite(value) && value > 0 ? value : 1;

const MINUTES_PER_HOUR = 60;
const AFTERNOON_THRESHOLD = 16 * MINUTES_PER_HOUR;
const LAST_TODAY_SUGGESTION = 23 * MINUTES_PER_HOUR;
const LATEST_SUGGESTED_END = LAST_TODAY_SUGGESTION + 30;
const LATE_START_LEAD_MINUTES = 30;
const DEFAULT_DURATION_MINUTES = 120;
const FUTURE_HOURS = { start: '08:00', end: '17:00' };
const CLOCK_TIME_PATTERN = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const MAX_ASSESSMENT_WINDOW_DAYS = 7;

/** Cộng/trừ số ngày lịch trên ngày `YYYY-MM-DD` hoặc `dd/MM/yyyy` theo UTC để không bị lệch múi giờ. */
export function addCalendarDays(dateValue: string, days: number): string {
  const iso = parseVietnameseDateToIso(dateValue);
  if (!iso) return '';
  const [yearText, monthText, dayText] = iso.split('-');
  const next = new Date(Date.UTC(Number(yearText), Number(monthText) - 1, Number(dayText) + days));
  const year = String(next.getUTCFullYear()).padStart(4, '0');
  const month = String(next.getUTCMonth() + 1).padStart(2, '0');
  const day = String(next.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/** Đổi mốc thời gian bất kỳ sang ngày lịch `YYYY-MM-DD` theo múi giờ Việt Nam (UTC+7). */
export function toVietnamIsoDate(value: string | Date): string {
  const formatted = formatVietnamDate(value, '');
  return formatted ? parseVietnameseDateToIso(formatted) : '';
}

function clockMinutes(clock: string): number {
  const [hour, minute] = clock.split(':').map(Number);
  return hour * MINUTES_PER_HOUR + minute;
}

function timeInputValue(minutes: number): string {
  const hour = Math.floor(minutes / MINUTES_PER_HOUR);
  const minute = minutes % MINUTES_PER_HOUR;
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

function suggestedHours(date: string, now: Date): { start: string; end: string } {
  const [today, time] = formatVietnamDateTimeLocalInput(now).split('T');
  if (date > today) return FUTURE_HOURS;
  if (date !== today) return { start: '', end: '' };

  const minutes = clockMinutes(time);
  if (minutes >= LAST_TODAY_SUGGESTION) return { start: '', end: '' };
  let startMinutes = (Math.floor(minutes / MINUTES_PER_HOUR) + 1) * MINUTES_PER_HOUR;
  if (minutes > AFTERNOON_THRESHOLD) startMinutes = minutes + LATE_START_LEAD_MINUTES;
  const endMinutes = Math.min(startMinutes + DEFAULT_DURATION_MINUTES, LATEST_SUGGESTED_END);
  return { start: timeInputValue(startMinutes), end: timeInputValue(endMinutes) };
}

function defaultSchedule(now: Date) {
  const today = toVietnamIsoDate(now);
  const hours = suggestedHours(today, now);
  if (hours.start) return { date: today, ...hours };
  return { date: addCalendarDays(today, 1), ...FUTURE_HOURS };
}

function scheduleInstant(date: string, time: string, original?: string): string | null {
  const isoDate = parseVietnameseDateToIso(date);
  if (!isoDate || !time) return null;
  const local = `${isoDate}T${time}`;
  const converted = parseVietnamDateTimeToIso(local);
  if (!converted) return null;
  // Giữ cả giây của đầu lịch cũ khi người dùng chưa đổi giá trị hiển thị.
  if (original && formatVietnamDateTimeLocalInput(original) === local) {
    return new Date(original).toISOString();
  }
  return converted;
}

function validDateValidator(control: AbstractControl<string>): ValidationErrors | null {
  const raw = (control.value ?? '').trim();
  if (!raw) return null;
  return parseVietnameseDateToIso(raw) ? null : { invalidDate: true };
}

function dateWindowValidator(control: AbstractControl): ValidationErrors | null {
  const start = parseVietnameseDateToIso(String(control.get('plannedStart')?.value ?? ''));
  const end = parseVietnameseDateToIso(String(control.get('plannedEnd')?.value ?? ''));
  if (!start || !end) return null;
  if (end < start) return { endBeforeStart: true };
  const maxEnd = addCalendarDays(start, MAX_ASSESSMENT_WINDOW_DAYS);
  if (maxEnd && end > maxEnd) return { endExceedsMaxRange: true };
  return null;
}

function notInPastValidator(control: AbstractControl): ValidationErrors | null {
  const start = parseVietnameseDateToIso(String(control.get('plannedStart')?.value ?? ''));
  if (!start) return null;
  return start < toVietnamIsoDate(new Date()) ? { startInPast: true } : null;
}

function startDateWithin7DaysValidator(
  getEditAssessment?: () => PreMissionAssessment | null,
): (control: AbstractControl) => ValidationErrors | null {
  return (control: AbstractControl): ValidationErrors | null => {
    const raw = (control.value ?? '').trim();
    if (!raw) return null;
    const start = parseVietnameseDateToIso(raw);
    if (!start) return null;
    const today = toVietnamIsoDate(new Date());
    const defaultMax = addCalendarDays(today, MAX_ASSESSMENT_WINDOW_DAYS);
    const edit = getEditAssessment?.();
    const editOrigStart = edit ? toVietnamIsoDate(edit.plannedStart) : '';
    const effectiveMax =
      editOrigStart && defaultMax && editOrigStart > defaultMax
        ? addCalendarDays(editOrigStart, MAX_ASSESSMENT_WINDOW_DAYS)
        : defaultMax;
    if (start < today || (effectiveMax && start > effectiveMax)) {
      return { startDateOutOfRange: true };
    }
    return null;
  };
}

/**
 * Lập hoặc chỉnh sửa hồ sơ đánh giá tiền khả thi (MF01): chọn khu vực, cột điện và ngày bay dự kiến.
 * Tạo mới gửi `POST /pre-mission-assessments`; chỉnh sửa gửi `POST /pre-mission-assessments/{id}/re-evaluate`.
 */
@Component({
  selector: 'app-assessment-create',
  imports: [FeedbackToast, ReactiveFormsModule, RouterLink, DateInput],
  templateUrl: './assessment-create.html',
  styleUrl: './assessment-create.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AssessmentCreate implements AfterViewInit, OnDestroy {
  private readonly api = inject(PreMissionApi);
  private readonly injector = inject(Injector);
  private readonly projectsApi = inject(ProjectsApi);
  private readonly targetSelection = inject(MissionTargetSelection);
  private readonly fb = inject(FormBuilder);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);
  private readonly toast = inject(ToastService);

  private readonly mapContainer = viewChild<ElementRef<HTMLDivElement>>('createMapContainer');
  private map: MapLibreMap | null = null;
  private markers: Marker[] = [];
  private spanLineId = '';
  private lineSpans: readonly SpanSummary[] = [];
  private spansSub?: Subscription;
  private appliedMapMode: LocalMapMode = 'pmtiles';
  private resizeObserver: ResizeObserver | null = null;
  private mapTimers: ReturnType<typeof setTimeout>[] = [];
  private towersSub: Subscription | null = null;
  private copiedTowerIds: readonly string[] = [];
  private readonly projectTowers = signal<readonly ProjectTower[]>([]);
  protected readonly projectLines = signal<readonly ProjectLineSummary[]>([]);

  protected readonly currentMapType = signal<LocalMapMode>('pmtiles');
  protected readonly spanLoadError = signal('');
  protected readonly routeSelectionError = signal('');

  protected readonly busy = signal(false);
  protected readonly loadingTowers = signal(false);
  protected readonly towerScopeError = signal('');
  protected readonly error = signal('');
  protected readonly editId = this.route.snapshot.queryParamMap.get('editId');
  protected readonly editAssessment = signal<PreMissionAssessment | null>(null);

  /** Dự án `Active` cho picker MF01 (BE-REQ-202: `projectId` bắt buộc khi tạo hồ sơ). */
  protected readonly projects = signal<readonly InspectionProjectSummary[]>([]);
  protected readonly projectsError = signal('');
  protected readonly loadingProjects = signal(false);
  protected readonly towers = signal<readonly AssessmentTowerOption[]>([]);
  protected readonly selectedLineId = signal('');
  protected readonly lineTowers = computed(() => {
    const ids = this.scopeLines().find((line) => line.id === this.selectedLineId())?.towerIds ?? [];
    const byId = new Map(this.towers().map((tower) => [tower.id, tower]));
    return ids.flatMap((id) => {
      const tower = byId.get(id);
      return tower ? [tower] : [];
    });
  });
  protected readonly selectedTowerIds = signal<readonly string[]>([]);
  protected readonly towerSearch = signal('');
  protected readonly minDate = toVietnamIsoDate(new Date());
  protected readonly maxDate = addCalendarDays(this.minDate, MAX_ASSESSMENT_WINDOW_DAYS);

  /**
   * Khóa idempotency: giữ nguyên khi gửi lại cùng nội dung (tránh tạo trùng hồ sơ), đổi khóa mới khi vùng, khung giờ
   * hoặc danh sách cột thay đổi (backend trả `409 IDEMPOTENCY_KEY_REUSED` nếu dùng lại khóa cho nội dung khác).
   */
  private readonly idempotency = new IdempotencyKeyTracker();

  private readonly defaultWindow = defaultSchedule(new Date());
  private readonly editProject = signal<InspectionProjectSummary | null>(null);
  protected readonly projectWindowLoading = signal(false);
  protected readonly projectWindowError = signal('');
  protected readonly manualLateToday = signal(false);

  protected readonly form = this.fb.nonNullable.group(
    {
      // Chỉ tạo mới mới gửi `projectId`; chỉnh sửa (re-evaluate) giữ nguyên dự án của hồ sơ.
      projectId: ['', this.editId ? [] : [Validators.required]],
      regionId: ['', [Validators.required]],
      plannedStart: [
        this.defaultWindow.date,
        [
          Validators.required,
          validDateValidator,
          startDateWithin7DaysValidator(() => this.editAssessment()),
        ],
      ],
      plannedEnd: [this.defaultWindow.date, [Validators.required, validDateValidator]],
      plannedStartTime: [this.defaultWindow.start, [Validators.required, Validators.pattern(CLOCK_TIME_PATTERN)]],
      plannedEndTime: [this.defaultWindow.end, [Validators.required, Validators.pattern(CLOCK_TIME_PATTERN)]],
      inspectorCount: [1, Validators.pattern(/^\d+$/)],
      analystCount: [1, Validators.pattern(/^\d+$/)],
      technicianCount: [1, Validators.pattern(/^\d+$/)],
      maxDronesLimit: [1, Validators.pattern(/^\d+$/)],
    },
    { validators: [dateWindowValidator, notInPastValidator, (control) => this.validateSchedule(control)] },
  );

  private readonly formValue = toSignal(this.form.valueChanges, { initialValue: this.form.getRawValue() });

  protected readonly cleanInspectors = computed(() => positiveQuota(this.formValue().inspectorCount));
  protected readonly cleanAnalysts = computed(() => positiveQuota(this.formValue().analystCount));
  protected readonly cleanTechnicians = computed(() => positiveQuota(this.formValue().technicianCount));
  protected readonly cleanMaxDrones = computed(() => positiveQuota(this.formValue().maxDronesLimit));

  protected readonly totalRequiredPersonnel = computed(() => {
    return this.cleanInspectors() + this.cleanAnalysts() + this.cleanTechnicians();
  });

  protected readonly selectedProject = computed(() => {
    const id = this.formValue().projectId;
    return this.projects().find((project) => project.id === id);
  });
  protected readonly formatProjectDate = formatVietnamDate;
  protected readonly editRegionName = computed(() => this.editProject()?.regionName ?? '—');

  protected readonly scopeLines = computed(() => {
    const available = new Set(this.towers().map((tower) => tower.id));
    const towersByLine = new Map<string, { code: string | null; towerIds: string[] }>();
    const ordered = [...this.projectTowers()].sort(
      (a, b) => (a.sequenceOrder ?? Infinity) - (b.sequenceOrder ?? Infinity),
    );
    for (const tower of ordered) {
      const id = tower.transmissionLineId;
      if (!id || !available.has(tower.towerId)) continue;
      const line = towersByLine.get(id) ?? { code: tower.transmissionLineCode, towerIds: [] };
      line.towerIds.push(tower.towerId);
      towersByLine.set(id, line);
    }

    const declaredLines = this.projectLines();
    if (declaredLines.length > 0) {
      return declaredLines.map((line) => ({
        id: line.id,
        code: line.lineCode,
        label: line.name ? `${line.lineCode} — ${line.name}` : line.lineCode,
        towerIds: towersByLine.get(line.id)?.towerIds ?? [],
      }));
    }

    return [...towersByLine.entries()].map(([id, line]) => ({
      id,
      code: line.code,
      label: line.code || '—',
      towerIds: line.towerIds,
    }));
  });

  /** Dự án của hồ sơ đang sửa (chỉ đọc); thiếu dữ liệu thì hiện `—`, không bịa. */
  protected readonly editProjectDisplay = computed(() => {
    const current = this.editAssessment();
    if (!current?.projectCode) return '—';
    return `${current.projectCode} — ${current.projectName || '—'}`;
  });

  protected readonly plannedStartValue = computed(() => this.formValue().plannedStart ?? '');
  protected readonly plannedEndValue = computed(() => this.formValue().plannedEnd ?? '');
  protected readonly minEndDate = computed(() => {
    const start = parseVietnameseDateToIso(this.plannedStartValue());
    return start && start > this.minDate ? start : this.minDate;
  });
  protected readonly maxEndDate = computed(() => {
    const base = this.minEndDate();
    return base ? addCalendarDays(base, MAX_ASSESSMENT_WINDOW_DAYS) : '';
  });

  protected readonly filteredTowers = computed(() => {
    const q = this.towerSearch().trim().toLowerCase();
    const list = this.lineTowers();
    if (!q) return list;
    return list.filter((t) => t.towerCode.toLowerCase().includes(q) || (t.address ?? '').toLowerCase().includes(q));
  });

  protected readonly selectedTowers = computed(() => {
    const byId = new Map(this.lineTowers().map((t) => [t.id, t]));
    return this.selectedTowerIds()
      .map((id) => byId.get(id))
      .filter((t): t is AssessmentTowerOption => !!t);
  });

  constructor() {
    // Khi thay đổi ngày bắt đầu, tự động co ngày kết thúc vào trong khoảng [ngày bắt đầu, +7 ngày].
    this.form.controls.plannedStart.valueChanges
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe((rawStart) => {
        const start = parseVietnameseDateToIso(rawStart);
        const end = parseVietnameseDateToIso(this.form.controls.plannedEnd.value);
        if (!start) return;
        if (!this.editId) this.applySuggestedHours(start);
        if (!end) return;
        const maxEnd = addCalendarDays(start, MAX_ASSESSMENT_WINDOW_DAYS);
        if (end < start) {
          this.form.controls.plannedEnd.setValue(start);
        } else if (maxEnd && end > maxEnd) {
          this.form.controls.plannedEnd.setValue(maxEnd);
        }
      });

    if (this.editId) {
      if (isValidGuid(this.editId)) this.prefillFromAssessment(this.editId);
      else this.error.set('Mã hồ sơ đánh giá không hợp lệ.');
      return;
    }
    this.loadProjects();
    const sourceId = this.route.snapshot.queryParamMap.get('assessmentId');
    if (sourceId && isValidGuid(sourceId)) {
      this.prefillFromAssessment(sourceId);
    }
  }

  ngAfterViewInit(): void {
    this.initMap();
  }

  ngOnDestroy(): void {
    this.towersSub?.unsubscribe();
    this.spansSub?.unsubscribe();
    this.cleanupMap();
  }

  /** Chọn dự án: khu vực của hồ sơ phải trùng khu vực dự án (BE trả `ASSESSMENT_PROJECT_REGION_MISMATCH`). */
  protected onProjectSelect(event: Event): void {
    const projectId = (event.target as HTMLSelectElement).value;
    this.form.controls.projectId.setValue(projectId);
    this.form.controls.projectId.markAsTouched();
    const project = this.projects().find((item) => item.id === projectId);
    this.form.controls.regionId.setValue(project?.regionId ?? '');
    this.towerSearch.set('');
    this.routeSelectionError.set('');
    this.selectedTowerIds.set([]);
    this.error.set('');
    this.loadTowers(project?.regionId ?? '', this.copiedTowerIds, project?.id);
  }

  protected retryProjectScope(): void {
    const edit = this.editAssessment();
    if (edit?.projectId) {
      this.loadTowers(edit.regionId, this.savedTowerIds(edit), edit.projectId);
      return;
    }
    const project = this.selectedProject();
    if (project) this.loadTowers(project.regionId, this.copiedTowerIds, project.id);
  }

  protected loadProjects(): void {
    this.loadingProjects.set(true);
    this.projectsError.set('');
    this.projectsApi
      .listActive()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingProjects.set(false)),
      )
      .subscribe({
        next: (list) => this.projects.set(list),
        error: (err: unknown) =>
          this.projectsError.set(describeHttpError(err, 'Không thể tải danh sách dự án kiểm tra.')),
      });
  }

  protected onTowerSearch(event: Event): void {
    this.towerSearch.set((event.target as HTMLInputElement).value);
  }

  protected isTowerSelected(id: string): boolean {
    return this.selectedTowerIds().includes(id);
  }

  protected getTowerSequence(id: string): number | null {
    const idx = this.selectedTowerIds().indexOf(id);
    return idx >= 0 ? idx + 1 : null;
  }

  protected onTowerCheckbox(id: string, event: Event): void {
    this.toggleTower(id);
    (event.target as HTMLInputElement).checked = this.isTowerSelected(id);
  }

  protected toggleTower(id: string): void {
    if (this.editId) return;
    const order = this.lineTowers().map((tower) => tower.id);
    const result = toggleContiguousTower(order, this.selectedTowerIds(), id);
    this.routeSelectionError.set(result.error);
    if (result.nextIds !== this.selectedTowerIds()) {
      this.selectedTowerIds.set(result.nextIds);
      this.renderMap(false);
    }
  }

  protected onLineSelect(event: Event): void {
    if (this.editId) return;
    const id = (event.target as HTMLSelectElement).value;
    this.selectedLineId.set(this.scopeLines().some((line) => line.id === id) ? id : '');
    this.towerSearch.set('');
    this.routeSelectionError.set('');
    this.selectedTowerIds.set([]);
    this.renderMap(true);
  }

  protected selectAllFiltered(): void {
    if (this.editId) return;
    this.routeSelectionError.set('');
    this.selectedTowerIds.set(this.lineTowers().map((tower) => tower.id));
    this.renderMap(true);
  }

  protected clearSelection(): void {
    if (this.editId) return;
    this.routeSelectionError.set('');
    this.selectedTowerIds.set([]);
    this.renderMap(false);
  }

  protected removeSelectedTower(id: string): void {
    this.toggleTower(id);
  }

  private hasContiguousRoute(towerIds: readonly string[]): boolean {
    return isContiguousTowerRange(
      this.lineTowers().map((tower) => tower.id),
      towerIds,
    );
  }

  protected normalizeQuota(name: QuotaField): void {
    const control = this.form.controls[name];
    if (control.disabled) return;
    const value = positiveQuota(control.value);
    if (control.value !== value) control.setValue(value);
  }

  protected incrementQuota(name: QuotaField): void {
    const control = this.form.controls[name];
    control.setValue(positiveQuota(control.value) + 1);
    control.markAsDirty();
  }

  protected decrementQuota(name: QuotaField): void {
    const control = this.form.controls[name];
    control.setValue(Math.max(1, positiveQuota(control.value) - 1));
    control.markAsDirty();
  }

  /** Chặn nhấn Enter trên input/select tự submit form lớn; vẫn cho Enter xuống dòng trong textarea. */
  protected onFormEnter(event: Event): void {
    const target = event.target as HTMLElement | null;
    const tagName = target?.tagName.toUpperCase();
    if (tagName === 'INPUT' || tagName === 'SELECT') {
      event.preventDefault();
    }
  }

  protected submit(): void {
    if (this.busy() || this.loadingTowers() || this.towerScopeError() || this.projectWindowLoading()) return;
    if (this.editId && !this.editAssessment()) return;
    this.error.set('');
    for (const field of QUOTA_FIELDS) this.normalizeQuota(field);
    this.form.updateValueAndValidity();
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.showSubmitError('Vui lòng kiểm tra lại dự án, khu vực, ngày bay dự kiến và định mức nhân sự, UAV.');
      return;
    }
    const towerIds = this.selectedTowers().map((tower) => tower.id);
    if (!towerIds.length) {
      this.showSubmitError('Vui lòng chọn ít nhất một cột điện trong phạm vi đánh giá.');
      return;
    }
    if (!this.editId && !this.hasContiguousRoute(towerIds)) {
      this.routeSelectionError.set(CONTIGUOUS_TOWER_RANGE_ERROR);
      return;
    }
    const raw = this.form.getRawValue();
    const { plannedStart, plannedEnd } = this.scheduleInstants(this.form);
    if (!plannedStart || !plannedEnd) return;
    const schedule = {
      plannedStart,
      plannedEnd,
      inspectorCount: raw.inspectorCount,
      analystCount: raw.analystCount,
      technicianCount: raw.technicianCount,
      maxDronesLimit: raw.maxDronesLimit,
    };
    this.busy.set(true);
    const toastAction = this.editId ? 'assessment-reeval' : 'assessment-create';
    this.toast.suppressTag(toastActionKey(toastAction, this.editId), 30_000);
    const createPayload = { ...schedule, projectId: raw.projectId, regionId: raw.regionId, towerIds };
    const request = this.editId
      ? this.api.reEvaluate(this.editId, schedule)
      : this.api.create({
          ...createPayload,
          idempotencyKey: this.idempotency.keyFor(createPayload),
        });
    request
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.busy.set(false)),
      )
      .subscribe({
        next: (created) => {
          this.toast.suppressTag(toastActionKey(toastAction, created.id));
          this.toast.action(toastAction, created.id);
          this.targetSelection.clear();
          void this.router.navigate(['/pre-mission', created.id], { state: { assessment: created } });
        },
        error: (err: unknown) =>
          this.showSubmitError(
            describeHttpError(err, 'Không thể lưu đánh giá tiền nhiệm vụ.'),
          ),
      });
  }

  private applySuggestedHours(date: string): void {
    const now = new Date();
    const hours = suggestedHours(date, now);
    this.manualLateToday.set(date === toVietnamIsoDate(now) && !hours.start);
    this.form.controls.plannedStartTime.setValue(hours.start);
    this.form.controls.plannedEndTime.setValue(hours.end);
  }

  private scheduleInstants(control: AbstractControl) {
    const assessment = this.editAssessment();
    const value = (key: string) => String(control.get(key)?.value ?? '');
    return {
      plannedStart: scheduleInstant(value('plannedStart'), value('plannedStartTime'), assessment?.plannedStart),
      plannedEnd: scheduleInstant(value('plannedEnd'), value('plannedEndTime'), assessment?.plannedEnd),
    };
  }

  private validateSchedule(control: AbstractControl): ValidationErrors | null {
    const { plannedStart, plannedEnd } = this.scheduleInstants(control);
    if (!plannedStart || !plannedEnd) return null;

    const start = Date.parse(plannedStart);
    const end = Date.parse(plannedEnd);
    if (end <= start) return { endNotAfterStart: true };
    if (end <= Date.now()) return { endInPast: true };

    const projectId = this.editAssessment()?.projectId || control.get('projectId')?.value;
    if (!projectId) return null;
    const project = this.editId ? this.editProject() : this.projects().find((item) => item.id === projectId);
    const projectStart = Date.parse(project?.startDate ?? '');
    const projectEnd = Date.parse(project?.endDate ?? '');
    if (!Number.isFinite(projectStart) || !Number.isFinite(projectEnd)) return { projectWindowMissing: true };
    if (start < projectStart || end > projectEnd) return { outsideProjectWindow: true };
    return null;
  }

  private loadEditProjectWindow(projectId: string): void {
    this.projectWindowLoading.set(true);
    this.projectWindowError.set('');
    this.projectsApi.get(projectId).pipe(
      takeUntilDestroyed(this.destroyRef),
      finalize(() => {
        this.projectWindowLoading.set(false);
        this.form.updateValueAndValidity();
      }),
    ).subscribe({
      next: ({ project }) => this.editProject.set(project),
      error: (err: unknown) =>
        this.projectWindowError.set(describeHttpError(err, 'Không thể tải thời gian của Đợt kiểm tra.')),
    });
  }

  protected retryEditProjectWindow(): void {
    const projectId = this.editAssessment()?.projectId;
    if (projectId) this.loadEditProjectWindow(projectId);
  }

  private showSubmitError(message: string): void {
    this.error.set(message);
    this.toast.error(message);
  }

  protected setMapType(mode: LocalMapMode): void {
    this.currentMapType.set(mode);
    this.applyMapMode(mode);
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

  private fitMapToBounds(): void {
    if (!this.map) return;
    const validTowers = this.getValidTowers();
    if (!validTowers.length) {
      fitLocalGisBounds(this.map, [], 36, 16);
      return;
    }

    const selectedIds = this.selectedTowerIds();
    const byId = new Map(validTowers.map((t) => [t.id, t]));
    const targetTowers = selectedIds.length
      ? selectedIds.map((id) => byId.get(id)).filter((t): t is AssessmentTowerOption => !!t)
      : validTowers;
    const coords: [number, number][] = targetTowers.map((t) => [t.longitude, t.latitude]);
    fitLocalGisBounds(this.map, coords, 36, 16);
  }

  private loadTowers(regionId: string, preselect: readonly string[] = [], projectId?: string): void {
    this.towersSub?.unsubscribe();
    this.towersSub = null;
    this.towers.set([]);
    this.projectTowers.set([]);
    this.projectLines.set([]);
    this.selectedLineId.set('');
    this.selectedTowerIds.set([]);
    this.towerScopeError.set('');
    this.renderMap(false);
    if (!regionId) {
      this.loadingTowers.set(false);
      return;
    }
    this.loadingTowers.set(true);
    if (!projectId) {
      this.loadingTowers.set(false);
      this.towerScopeError.set('Thiếu Đợt kiểm tra của hồ sơ.');
      return;
    }
    const source = this.loadProjectTowers(projectId);
    this.towersSub = source
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.loadingTowers.set(false)),
      )
      .subscribe({
        next: (list) => {
          this.towers.set(list);
          this.applyScopePrefill(preselect);
          this.scheduleMapTask(() => {
            this.map?.resize();
            this.renderMap(true);
          }, 100);
        },
        error: (err: unknown) =>
          this.towerScopeError.set(describeHttpError(err, 'Không thể tải danh sách Vị trí cột.')),
      });
  }

  private applyScopePrefill(preselect: readonly string[]): void {
    const lines = this.scopeLines();
    const gisIds = this.editId ? [] : this.targetSelection.selected().map((tower) => tower.towerId);
    const wanted = [...new Set([...preselect, ...gisIds])];
    const matched = lines.find((line) => wanted.length && wanted.every((id) => line.towerIds.includes(id)));
    if (this.editId && !matched) {
      this.towerScopeError.set('Không xác định được một Đường dây cho các Vị trí cột đã lưu.');
      return;
    }
    const line = matched ?? (lines.length === 1 ? lines[0] : undefined);
    if (!line) return;
    this.selectedLineId.set(line.id);
    if (this.editId) {
      this.selectedTowerIds.set(line.towerIds.filter((id) => wanted.includes(id)));
      return;
    }
    const indexes = wanted.map((id) => line.towerIds.indexOf(id)).filter((index) => index >= 0);
    this.selectedTowerIds.set(indexes.length
      ? line.towerIds.slice(Math.min(...indexes), Math.max(...indexes) + 1) : []);
  }

  private savedTowerIds(assessment: PreMissionAssessment): readonly string[] {
    return [...assessment.towers].sort((a, b) => a.sequence - b.sequence).map((tower) => tower.towerId);
  }

  private loadProjectTowers(projectId: string): Observable<readonly AssessmentTowerOption[]> {
    return this.projectsApi.get(projectId).pipe(
      switchMap(({ project, towers }) => {
        this.form.controls.regionId.setValue(project.regionId);
        if (this.editId) this.editProject.set(project);
        this.projectLines.set(project.transmissionLines ?? []);
        this.projectTowers.set(towers);
        if (!towers.length) return of([]);
        // Chỉ dùng cột được BE gán vào đợt, kể cả khi nhiều đợt dùng chung Khu vực.
        const allowed = new Set(towers.map((tower) => tower.towerId));
        return this.api.getRegionTowers(project.regionId).pipe(
          map((rows) => rows.filter((tower) => allowed.has(tower.id))),
        );
      }),
    );
  }

  /** Nạp lại dữ liệu từ hồ sơ cũ khi chỉnh sửa hoặc sao chép phạm vi. */
  private prefillFromAssessment(id: string): void {
    this.api
      .get(id)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (a) => {
          if (this.editId) {
            const status = a.status.toUpperCase();
            if (a.completedMissionId || ['CANCELLED', 'COMPLETED', 'EXPIRED', 'EVALUATING'].includes(status)) {
              this.error.set('Hồ sơ ở trạng thái hiện tại không thể chỉnh sửa.');
              return;
            }
            this.editAssessment.set(a);
            this.form.patchValue({
              plannedStart: toVietnamIsoDate(a.plannedStart),
              plannedEnd: toVietnamIsoDate(a.plannedEnd),
              plannedStartTime: formatVietnamDateTimeLocalInput(a.plannedStart).slice(11),
              plannedEndTime: formatVietnamDateTimeLocalInput(a.plannedEnd).slice(11),
              maxDronesLimit: positiveQuota(a.maxDronesLimit),
            });
            if (a.projectId) this.loadEditProjectWindow(a.projectId);
          }
          if (typeof a.inspectorCount === 'number' && a.inspectorCount >= 1) {
            this.form.controls.inspectorCount.setValue(a.inspectorCount);
          }
          if (typeof a.analystCount === 'number' && a.analystCount >= 1) {
            this.form.controls.analystCount.setValue(a.analystCount);
          }
          if (typeof a.technicianCount === 'number' && a.technicianCount >= 1) {
            this.form.controls.technicianCount.setValue(a.technicianCount);
          }
          const orderedTowerIds = this.savedTowerIds(a);
          if (this.editId) {
            this.form.controls.regionId.setValue(a.regionId);
            this.loadTowers(a.regionId, orderedTowerIds, a.projectId ?? undefined);
          } else {
            this.copiedTowerIds = orderedTowerIds;
          }
        },
        error: (err: unknown) => this.error.set(describeHttpError(err, 'Không thể tải hồ sơ đánh giá.')),
      });
  }

  private initMap(): void {
    const container =
      this.mapContainer()?.nativeElement ??
      (document.getElementById('createScopeMapContainer') as HTMLDivElement | null);
    if (!container) return;

    this.cleanupMap();

    const validTowers = this.getValidTowers();
    const initialMode = resolveLocalMapMode(
      validTowers.map((t) => ({ latitude: t.latitude, longitude: t.longitude })),
      this.currentMapType(),
    );
    this.currentMapType.set(initialMode);
    this.appliedMapMode = initialMode;

    const map = createLocalGisMap(container, {
      mode: initialMode,
      center: DEFAULT_LOCAL_MAP_CENTER,
      zoom: DEFAULT_LOCAL_MAP_ZOOM,
      onFallbackToSchematic: () => this.handleSchematicFallback(),
    });
    if (!map) return;

    this.map = map;
    if (typeof ResizeObserver !== 'undefined') {
      this.resizeObserver = new ResizeObserver(() => this.map?.resize());
      this.resizeObserver.observe(container);
    }

    this.scheduleMapTask(() => {
      this.map?.resize();
      this.renderMap(true);
    }, 100);
    this.scheduleMapTask(() => this.map?.resize(), 300);
  }

  private renderMap(fit = false): void {
    const validTowers = this.getValidTowers();
    const resolvedMode = resolveLocalMapMode(
      validTowers.map((t) => ({ latitude: t.latitude, longitude: t.longitude })),
      this.currentMapType(),
    );
    if (resolvedMode !== this.currentMapType()) {
      this.currentMapType.set(resolvedMode);
    }

    const selectedIds = this.selectedTowerIds();
    const towerCoords = new Map<string, [number, number]>(
      validTowers.map((t) => [t.id, [t.longitude, t.latitude]]),
    );
    if (!this.map) return;

    this.applyMapMode(resolvedMode);
    this.clearMarkers();
    this.drawSpans();

    const selectedSet = new Set(selectedIds);
    for (const tower of validTowers) {
      const coords = towerCoords.get(tower.id);
      if (!coords) continue;
      const seq = selectedSet.has(tower.id) ? selectedIds.indexOf(tower.id) + 1 : null;
      const isStart = seq === 1;
      const isEnd = seq !== null && selectedIds.length > 1 && seq === selectedIds.length;
      const element = this.createTowerMarkerElement(tower, seq, isStart, isEnd);
      const marker = new Marker({ element }).setLngLat(coords).addTo(this.map);
      this.markers.push(marker);
    }

    if (fit) {
      this.fitMapToBounds();
    }
  }

  private drawSpans(): void {
    if (!this.map) return;
    const lineId = this.selectedLineId();
    if (lineId !== this.spanLineId) {
      this.spanLineId = lineId;
      this.spansSub?.unsubscribe();
      this.lineSpans = [];
      this.spanLoadError.set('');
      if (lineId) this.loadLineSpans(lineId);
    }
    const positions = new Map(this.getValidTowers().map((tower) =>
      [tower.id, [tower.longitude, tower.latitude] as const]));
    renderSpanRoute(this.map, this.lineSpans, selectedSpans(this.lineSpans, this.selectedTowerIds()), positions);
  }

  private loadLineSpans(lineId: string): void {
    this.spansSub = this.injector.get(LinesApi).listAllSpans(lineId).subscribe({
      next: (spans) => {
        this.lineSpans = spans;
        this.drawSpans();
      },
      error: (err: unknown) =>
        this.spanLoadError.set(describeHttpError(err, 'Không thể tải các khoảng cột của đường dây.')),
    });
  }

  /** Lọc bỏ an toàn bản ghi tọa độ hỏng (NaN, null, ngoài biên WGS84) để không làm mất các cột hợp lệ. */
  private getValidTowers(): AssessmentTowerOption[] {
    return filterValidCoordinates(this.lineTowers(), (t) => ({
      latitude: t.latitude,
      longitude: t.longitude,
    }));
  }

  private applyMapMode(mode: LocalMapMode): void {
    if (!this.map || this.appliedMapMode === mode) return;
    this.appliedMapMode = mode;
    this.map.setStyle(buildLocalGisStyle(mode));
  }

  private handleSchematicFallback(): void {
    this.appliedMapMode = 'schematic';
    this.currentMapType.set('schematic');
  }

  private createTowerMarkerElement(
    tower: AssessmentTowerOption,
    seq: number | null,
    isStart = false,
    isEnd = false,
  ): HTMLButtonElement {
    const btn = document.createElement('button');
    btn.type = 'button';
    const meta = tower.towerType ? ` · ${tower.towerType}` : '';
    const label = seq !== null ? `Thứ tự #${seq}: ${tower.towerCode}${meta}` : `${tower.towerCode}${meta}`;
    btn.title = label;
    btn.setAttribute('aria-label', label);
    btn.disabled = Boolean(this.editId);
    if (!this.editId) btn.addEventListener('click', () => this.toggleTower(tower.id));

    if (seq !== null) {
      btn.className = 'tower-pin-wrapper';
      const pin = document.createElement('span');
      pin.className = 'evn-tower-pin';
      if (isStart) pin.classList.add('is-start');
      else if (isEnd) pin.classList.add('is-end');
      const numberSpan = document.createElement('span');
      numberSpan.className = 'pin-number';
      numberSpan.textContent = String(seq);
      pin.appendChild(numberSpan);
      btn.appendChild(pin);
      return btn;
    }

    btn.className = 'evn-tower-dot';
    return btn;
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

  private cleanupMap(): void {
    for (const timer of this.mapTimers) clearTimeout(timer);
    this.mapTimers = [];
    this.resizeObserver?.disconnect();
    this.resizeObserver = null;
    this.clearMarkers();
    if (!this.map) return;
    try {
      this.map.remove();
    } catch {
      // Bỏ qua nếu instance bản đồ đã bị hủy trước đó
    }
    this.map = null;
  }
}
