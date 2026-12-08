import {
  afterNextRender,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  computed,
  inject,
  input,
  OnInit,
  output,
  viewChild,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RegionLookup, TowerSummary, TowerUpsertRequest } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';

type TowerFormControl = 'transmissionLineId' | 'towerCode' | 'towerType' | 'address' | 'latitude' | 'longitude' | 'sequenceOrder';

/**
 * Modal form for POST /towers and PUT /towers/{id}. The parent performs the request.
 * V3: tuyến là bắt buộc; khu vực của cột lấy theo tuyến để tránh `TOWER_LINE_REGION_MISMATCH`.
 */
@Component({
  selector: 'app-tower-form-dialog',
  imports: [ReactiveFormsModule],
  templateUrl: './tower-form-dialog.html',
  styleUrl: './tower-form-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class TowerFormDialog implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly tower = input<TowerSummary | null>(null);
  readonly regions = input.required<readonly RegionLookup[]>();
  readonly lines = input.required<readonly TransmissionLineSummary[]>();
  /** Lỗi tải danh sách tuyến (hiện thật cho người dùng, không coi như "không có tuyến"). */
  readonly linesError = input('');
  readonly busy = input(false);
  readonly errorMessage = input('');
  readonly submitted = output<TowerUpsertRequest>();
  readonly closed = output<void>();

  protected readonly form = this.fb.group({
    transmissionLineId: this.fb.nonNullable.control('', Validators.required),
    towerCode: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(50)]),
    towerType: this.fb.nonNullable.control('', Validators.maxLength(100)),
    address: this.fb.nonNullable.control('', Validators.maxLength(500)),
    latitude: this.fb.control<number | null>(null, [Validators.required, Validators.min(-90), Validators.max(90)]),
    longitude: this.fb.control<number | null>(null, [Validators.required, Validators.min(-180), Validators.max(180)]),
    sequenceOrder: this.fb.control<number | null>(null, [Validators.required, Validators.min(1), Validators.pattern(/^\d+$/)]),
  });

  private readonly selectedLineId = toSignal(this.form.controls.transmissionLineId.valueChanges, { initialValue: '' });

  /** Khu vực hiển thị (chỉ đọc) theo tuyến đang chọn. */
  protected readonly selectedLineRegion = computed(() => {
    const line = this.lines().find((item) => item.id === this.selectedLineId());
    if (!line) return '';
    const region = this.regions().find((item) => item.id === line.regionId);
    return line.regionName || region?.name || '—';
  });

  /**
   * Sửa cột mà BE không trả `isActive`: không đoán `true` (có thể vô tình kích hoạt lại cột đã ngừng),
   * chặn lưu và yêu cầu tải lại dữ liệu cột.
   */
  protected readonly missingActiveFlag = computed(() => {
    const current = this.tower();
    return current !== null && typeof current.isActive !== 'boolean';
  });

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  ngOnInit(): void {
    const tower = this.tower();
    if (tower) {
      this.form.reset({
        transmissionLineId: tower.transmissionLineId ?? '',
        towerCode: tower.towerCode,
        towerType: tower.towerType ?? '',
        address: tower.address ?? '',
        latitude: tower.latitude,
        longitude: tower.longitude,
        sequenceOrder: tower.sequenceOrder ?? null,
      });
    }
  }

  protected hasError(control: TowerFormControl): boolean {
    const target = this.form.controls[control];
    return target.invalid && (target.touched || target.dirty);
  }

  protected submit(): void {
    if (this.busy()) return;
    if (this.missingActiveFlag()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const line = this.lines().find((item) => item.id === value.transmissionLineId);
    if (!line) {
      this.form.controls.transmissionLineId.setErrors({ required: true });
      this.form.controls.transmissionLineId.markAsTouched();
      return;
    }
    // Sửa cột giữ nguyên trạng thái hoạt động hiện tại (đã chắc chắn là boolean ở trên); tạo mới luôn hoạt động.
    const isActive = this.tower()?.isActive ?? true;
    this.submitted.emit({
      regionId: line.regionId,
      transmissionLineId: line.id,
      towerCode: value.towerCode.trim(),
      towerType: value.towerType.trim() || undefined,
      address: value.address.trim() || undefined,
      latitude: Number(value.latitude),
      longitude: Number(value.longitude),
      sequenceOrder: Number(value.sequenceOrder),
      isActive,
    });
  }

  /** Native Escape fires `cancel`; route it through the parent so state stays in sync. */
  protected onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected close(): void {
    if (!this.busy()) {
      try {
        const dlg = this.dialog()?.nativeElement;
        if (dlg?.open) dlg.close();
      } catch {
        // no-op
      }
      this.closed.emit();
    }
  }
}
