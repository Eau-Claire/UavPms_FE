import { FeedbackToast } from '../../../../shared/ui/feedback-toast.directive';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  inject,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { concatMap, finalize, of, Subscription, tap } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { Pagination } from '../../../../shared/components/pagination/pagination';
import { DEFAULT_PAGE_SIZE } from '../../../../shared/utils';
import { DroneManagementApi } from '../../data-access/drone-management-api';
import {
  BIST_CHECK_FIELDS, BIST_NUMERIC_FIELDS, droneTechnicalState, watchBistFailures, flightControllerForm, flightControllerPayload,
  inspectionForm, inspectionPayload, isSameActiveController,
} from '../../data-access/drone-technical-check';
import { BetaflightSerialService } from '../../../../core/services/betaflight-serial.service';
import {
  CreateUavRequest,
  UAV_OPERATIONAL_STATUSES,
  UAV_TECHNICAL_HEALTHS,
  UavOperationalStatus,
  UavRecord,
  UavTechnicalHealth,
} from '../../../../models/drone-management.models';
import { Auth } from '../../../../core/auth/auth';
import { statusLabel as sharedStatusLabel } from '../../../../shared/status/status';
import { describeHttpError } from '../../../../shared/errors/business-error-messages';
import { statusColorClass, statusLabel as globalStatusLabel } from '../../../../shared/status/status';
import {
  canEditDroneFleet,
  canPerformDroneBist,
  formatVietnamDateTime,
  MultiRolePrincipal,
} from '../../../../shared/utils';
import { RegionLookup } from '../../../../models/assets.models';

@Component({
  selector: 'app-drone-management',
  imports: [FeedbackToast, ReactiveFormsModule, RouterLink, Pagination],
  templateUrl: './drone-management.html',
  styleUrl: './drone-management.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class DroneManagement {
  private readonly api = inject(DroneManagementApi);
  private readonly fb = inject(FormBuilder);
  private readonly destroyRef = inject(DestroyRef);
  private readonly auth = inject(Auth);
  private readonly toast = inject(ToastService);
  private readonly serial = inject(BetaflightSerialService);

  /** `POST /drones`: managers and technicians. Others read only. */
  protected readonly canEditDrone = computed(() =>
    canEditDroneFleet(this.auth.user() as MultiRolePrincipal | null),
  );

  protected readonly operationalStatuses = UAV_OPERATIONAL_STATUSES;
  protected readonly technicalHealths = UAV_TECHNICAL_HEALTHS;
  protected readonly drones = signal<readonly UavRecord[]>([]);
  protected readonly initialLoading = signal(true);
  protected readonly fetching = signal(false);
  protected readonly loading = computed(() => this.initialLoading() || this.fetching());
  protected readonly skeletonRows = Array.from({ length: 10 }, (_, i) => i + 1);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly successMessage = signal('');
  protected readonly regions = signal<readonly RegionLookup[]>([]);
  protected readonly regionsLoading = signal(true);
  protected readonly regionsError = signal('');

  private droneLoad: Subscription | null = null;

  // Filters
  protected readonly search = signal('');
  protected readonly statusFilter = signal<UavOperationalStatus | ''>('');
  protected readonly healthFilter = signal<UavTechnicalHealth | ''>('');
  protected readonly includeInactive = signal(false);
  protected readonly hasActiveFilters = computed(() =>
    Boolean(this.search().trim() || this.statusFilter() || this.healthFilter() || this.includeInactive()),
  );

  // Pagination
  protected readonly page = signal(1);
  protected readonly pageSize = signal(DEFAULT_PAGE_SIZE);
  protected readonly totalPages = computed(() =>
    Math.max(1, Math.ceil(this.filteredDrones().length / this.pageSize())),
  );
  protected readonly paginatedDrones = computed(() => {
    const p = this.page();
    const s = this.pageSize();
    return this.filteredDrones().slice((p - 1) * s, p * s);
  });

  // Create modal state
  protected readonly modalOpen = signal(false);
  protected readonly canInspect = computed(() => canPerformDroneBist(this.auth.user() as MultiRolePrincipal | null));
  protected readonly inspectOnCreate = signal(false);
  protected readonly createdDrone = signal<UavRecord | null>(null);
  protected readonly createError = signal('');
  protected readonly readingSerial = signal(false);
  protected readonly serialSupported = this.serial.isWebSerialSupported();
  protected readonly fcForm = flightControllerForm(this.fb);
  protected readonly bistForm = inspectionForm(this.fb);
  protected readonly bistFailures = watchBistFailures(this.bistForm, this.destroyRef);
  protected readonly bistNumbers = BIST_NUMERIC_FIELDS;
  protected readonly bistChecks = BIST_CHECK_FIELDS;

  // Statistics
  protected readonly stats = computed(() => {
    const list = this.drones();
    return {
      total: list.length,
      available: list.filter((d) => d.operationalStatus === 'Available').length,
      inUse: list.filter((d) => d.operationalStatus === 'InUse' || d.operationalStatus === 'Reserved').length,
      maintenance: list.filter((d) => ['Maintenance', 'Unavailable', 'Lost'].includes(d.operationalStatus)).length,
      healthy: list.filter((d) => this.technicalState(d).ready).length,
      warning: list.filter((d) => d.technicalHealth === 'Warning').length,
      critical: list.filter((d) => d.technicalHealth === 'Critical').length,
    };
  });

  // Filtered List (case/separator insensitive so backend casing like HEALTHY / IN_USE always matches)
  protected readonly filteredDrones = computed(() => {
    const term = this.search().trim().toLowerCase();
    const norm = (val?: string | null) => (val || '').trim().toUpperCase().replace(/[\s_-]/g, '');
    const st = norm(this.statusFilter());
    const hl = norm(this.healthFilter());

    const matching = this.drones().filter((drone) => {
      const matchTerm =
        !term ||
        `${drone.code} ${drone.name} ${drone.model} ${drone.serialNumber || ''} ${drone.activeFlightController?.flightControllerUid || ''}`
          .toLowerCase()
          .includes(term);
      const matchStatus = !st || norm(drone.operationalStatus) === st;
      const matchHealth = hl === 'HEALTHY' ? this.technicalState(drone).ready : !hl || norm(drone.technicalHealth) === hl;
      const matchActive = this.includeInactive() || norm(drone.operationalStatus) !== 'UNAVAILABLE';
      return matchTerm && matchStatus && matchHealth && matchActive;
    });

    // Mặc định mới nhất lên đầu: (updatedAt || createdAt) giảm dần, đồng hạng thì createdAt giảm dần.
    const timeOf = (iso?: string | null): number => {
      const ms = Date.parse(iso ?? '');
      return Number.isFinite(ms) ? ms : 0;
    };
    return [...matching].sort((a, b) => {
      const byLatest = timeOf(b.updatedAt || b.createdAt) - timeOf(a.updatedAt || a.createdAt);
      return byLatest !== 0 ? byLatest : timeOf(b.createdAt) - timeOf(a.createdAt);
    });
  });

  // Drone Create Form
  protected readonly droneForm = this.fb.nonNullable.group({
    code: ['', Validators.required],
    name: ['', Validators.required],
    model: ['', Validators.required],
    category: [''],
    serialNumber: [''],
    assignedRegionId: [''],
    // Để trống cho người dùng tự nhập, không điền sẵn số liệu mẫu.
    flightEnduranceMinutes: [null as number | null, [Validators.required, Validators.min(5)]],
    operationalRangeKm: [null as number | null, [Validators.required, Validators.min(1)]],
    cameraPayloadInfo: [''],
    batteryLevel: [null as number | null, [Validators.min(0), Validators.max(100)]],
    operationalStatus: ['Available' as UavOperationalStatus],
  });

  constructor() {
    this.loadDrones();
    this.loadRegions();
  }

  private loadRegions(): void {
    this.regionsLoading.set(true);
    this.regionsError.set('');
    this.api
      .getRegions()
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => this.regionsLoading.set(false)),
      )
      .subscribe({
        next: (regions) => this.regions.set(regions),
        error: () => {
          this.regions.set([]);
          this.regionsError.set('Không thể tải danh sách khu vực. Vui lòng thử lại trước khi lưu UAV.');
        },
      });
  }

  protected loadDrones(): void {
    this.droneLoad?.unsubscribe();
    this.fetching.set(true);
    this.error.set('');
    this.droneLoad = this.api
      .getDrones(this.includeInactive() ? { includeInactive: true } : {})
      .pipe(
        takeUntilDestroyed(this.destroyRef),
        finalize(() => {
          this.initialLoading.set(false);
          this.fetching.set(false);
        }),
      )
      .subscribe({
        next: (items) => this.drones.set(items),
        error: (err: unknown) => this.error.set(describeHttpError(err, 'Không thể tải danh sách thiết bị UAV.')),
      });
  }

  protected onSearchEvent(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.search.set(target?.value ?? '');
    this.page.set(1);
  }

  protected onStatusEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.statusFilter.set((target?.value ?? '') as UavOperationalStatus | '');
    this.page.set(1);
  }

  protected onHealthEvent(event: Event): void {
    const target = event.target as HTMLSelectElement | null;
    this.healthFilter.set((target?.value ?? '') as UavTechnicalHealth | '');
    this.page.set(1);
  }

  protected onActiveFilterEvent(event: Event): void {
    this.includeInactive.set((event.target as HTMLInputElement | null)?.checked ?? false);
    if (!this.includeInactive() && this.statusFilter() === 'Unavailable') this.statusFilter.set('');
    this.page.set(1);
    this.loadDrones();
  }

  protected resetFilters(): void {
    this.search.set('');
    this.statusFilter.set('');
    this.healthFilter.set('');
    this.page.set(1);
    if (this.includeInactive()) {
      this.includeInactive.set(false);
      this.loadDrones();
    }
  }

  protected isDroneInactive(status: UavOperationalStatus): boolean {
    return status?.trim().toLowerCase() === 'unavailable';
  }

  protected readonly statusColorClass = statusColorClass;
  protected readonly globalStatusLabel = globalStatusLabel;

  // --- CRUD Actions ---
  protected openCreate(): void {
    if (!this.canEditDrone()) return;
    this.createdDrone.set(null);
    this.inspectOnCreate.set(false);
    this.createError.set('');
    this.fcForm.reset();
    this.bistForm.reset();
    this.droneForm.reset({
      code: '',
      name: '',
      model: '',
      category: '',
      serialNumber: '',
      assignedRegionId: '',
      flightEnduranceMinutes: null,
      operationalRangeKm: null,
      cameraPayloadInfo: '',
      batteryLevel: null,
      operationalStatus: 'Available',
    });
    this.modalOpen.set(true);
  }

  protected closeModal(): void {
    if (this.busy() || this.readingSerial()) return;
    this.modalOpen.set(false);
  }

  protected setInspectOnCreate(enabled: boolean): void {
    if (this.canInspect() && !this.createdDrone()) this.inspectOnCreate.set(enabled);
  }

  protected async readCreateSerial(): Promise<void> {
    if (!this.canInspect() || !this.inspectOnCreate() || this.busy() || this.readingSerial()) return;
    this.readingSerial.set(true);
    this.createError.set('');
    try {
      const metadata = await this.serial.connectRealSerial();
      this.fcForm.patchValue({
        flightControllerUid: metadata.uid,
        boardIdentifier: metadata.boardIdentifier ?? '',
        firmwareName: metadata.firmwareName ?? '',
        firmwareVersion: metadata.firmwareVersion ?? '',
      });
      this.bistForm.controls.sourceType.setValue('fc');
    } catch (err: unknown) {
      const msg = err instanceof Error && err.message ? err.message : '';
      this.createError.set(msg || 'Không thể đọc thông tin Flight Controller qua cổng Serial.');
    } finally {
      this.readingSerial.set(false);
    }
  }

  protected saveDrone(): void {
    if (!this.canEditDrone() || this.busy() || this.readingSerial()) return;
    this.createError.set('');
    const pending = this.createdDrone();
    if (this.inspectOnCreate() && !this.canInspect()) {
      this.createError.set('Tài khoản hiện tại không có quyền lưu FC và BIST.');
      return;
    }
    const withInspection = this.inspectOnCreate();
    const controller = flightControllerPayload(this.fcForm);
    const inspection = withInspection ? inspectionPayload(this.bistForm) : null;
    if (withInspection && (!controller.flightControllerUid || !inspection?.metrics.length)) {
      this.fcForm.markAllAsTouched();
      this.bistForm.markAllAsTouched();
      this.createError.set('Nhập UID của Flight Controller và ít nhất một số đo hoặc kết quả kiểm tra BIST.');
      return;
    }
    if (!pending && this.droneForm.invalid) {
      this.droneForm.markAllAsTouched();
      return;
    }

    const val = this.droneForm.getRawValue();
    this.busy.set(true);

    const createPayload: CreateUavRequest = {
      code: val.code,
      name: val.name,
      model: val.model,
      category: val.category || undefined,
      serialNumber: val.serialNumber,
      assignedRegionId: val.assignedRegionId || null,
      operationalStatus: val.operationalStatus,
      flightEnduranceMinutes: Number(val.flightEnduranceMinutes),
      operationalRangeKm: Number(val.operationalRangeKm),
      cameraPayloadInfo: val.cameraPayloadInfo,
      batteryLevel: val.batteryLevel === null ? undefined : Number(val.batteryLevel),
    };

    let stepError = 'Không thể tạo mới UAV.';
    const creation = pending ? of(pending) : this.api.createDrone(createPayload);
    creation.pipe(
      concatMap((created) => {
        this.rememberCreatedDrone(created);
        if (!inspection) return of(created);
        const active = created.activeFlightController;
        stepError = 'Không thể ghép nối Flight Controller.';
        const pairing = active && isSameActiveController(active, controller)
          ? of(active)
          : this.api.pairFlightController(created.id, controller);
        return pairing.pipe(
          concatMap((binding) => {
            const paired = { ...created, activeFlightController: binding };
            this.rememberCreatedDrone(paired);
            stepError = 'Không thể lưu biên bản kiểm định kỹ thuật.';
            return this.api.submitUavInspection(created.id, inspection).pipe(tap((saved) => {
              const missingMetricCodes = [...inspection.missingMetricCodes, ...(saved.missingMetricCodes ?? [])];
              const lastTechnicalInspection = { ...saved, missingMetricCodes };
              this.rememberCreatedDrone({ ...paired, lastTechnicalInspection });
            }));
          }),
        );
      }),
      takeUntilDestroyed(this.destroyRef),
      finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        this.modalOpen.set(false);
        this.showNotification(withInspection ? 'Đã tạo UAV và lưu kiểm định thành công.' : 'Đã tạo UAV thành công.');
      },
      error: (err: unknown) => this.createError.set(describeHttpError(err, stepError)),
    });
  }

  private rememberCreatedDrone(drone: UavRecord): void {
    this.createdDrone.set(drone);
    this.drones.update((list) => [drone, ...list.filter((item) => item.id !== drone.id)]);
  }

  // --- Helpers ---
  protected statusLabel(status: string): string {
    return status ? sharedStatusLabel(status) : 'Chưa rõ';
  }

  protected technicalState(drone: UavRecord) {
    return droneTechnicalState(drone.activeFlightController, drone.lastTechnicalInspection);
  }

  protected formatDateTime(iso?: string | null, fallback = 'Chưa hoàn thành'): string {
    return formatVietnamDateTime(iso, fallback);
  }

  private showNotification(msg: string): void {
    this.toast.success(msg);
  }
}
