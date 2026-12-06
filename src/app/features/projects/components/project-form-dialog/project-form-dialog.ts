import { afterNextRender, ChangeDetectionStrategy, Component, computed, ElementRef, inject, input, OnInit, output, signal, viewChild } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { InspectionProjectSummary, ProjectCreateRequest } from '../../../../models/projects.models';
import { DateInput, parseDisplayDateToIso } from '../../../../shared/components/date-input/date-input';
import { formatVietnamDate, parseDateInputToIso } from '../../../../shared/utils';

type ProjectFormControl = 'projectCode' | 'name' | 'regionId' | 'startDate' | 'endDate' | 'description';

/** Độ dài cột DB `InspectionProjects` (BE-REQ-202 §4.4). */
const MAX_PROJECT_CODE_LENGTH = 50;
const MAX_PROJECT_NAME_LENGTH = 200;

/**
 * Form `POST /projects` / `PUT /projects/{id}`; trang cha gửi request.
 * Tạo mới cho chọn tuyến làm phạm vi ban đầu (`transmissionLineIds`); sửa phạm vi ở trang chi tiết.
 */
@Component({
  selector: 'app-project-form-dialog',
  imports: [ReactiveFormsModule, DateInput],
  templateUrl: './project-form-dialog.html',
  // Dùng chung style dialog của form cột điện để giao diện đồng nhất.
  styleUrls: ['../../../towers/components/tower-form-dialog/tower-form-dialog.scss', './project-form-dialog.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ProjectFormDialog implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly project = input<InspectionProjectSummary | null>(null);
  readonly regions = input.required<readonly RegionLookup[]>();
  readonly lines = input<readonly TransmissionLineSummary[]>([]);
  readonly busy = input(false);
  readonly errorMessage = input('');
  readonly submitted = output<ProjectCreateRequest>();
  readonly closed = output<void>();

  protected readonly maxCode = MAX_PROJECT_CODE_LENGTH;
  protected readonly maxName = MAX_PROJECT_NAME_LENGTH;
  protected readonly selectedLineIds = signal<ReadonlySet<string>>(new Set());
  protected readonly dateRangeInvalid = signal(false);

  protected readonly form = this.fb.group({
    projectCode: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(MAX_PROJECT_CODE_LENGTH)]),
    name: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(MAX_PROJECT_NAME_LENGTH)]),
    description: this.fb.nonNullable.control(''),
    regionId: this.fb.nonNullable.control('', Validators.required),
    startDate: this.fb.nonNullable.control('', Validators.required),
    endDate: this.fb.nonNullable.control('', Validators.required),
  });

  private readonly regionId = toSignal(this.form.controls.regionId.valueChanges, { initialValue: '' });

  /** Chỉ tuyến cùng khu vực dự án (BE chặn `PROJECT_TOWER_REGION_MISMATCH`). */
  protected readonly regionLines = computed(() => this.lines().filter((line) => line.regionId === this.regionId()));

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  ngOnInit(): void {
    const project = this.project();
    if (!project) return;
    this.form.reset({
      projectCode: project.projectCode,
      name: project.name,
      description: project.description ?? '',
      regionId: project.regionId,
      startDate: toDateInput(project.startDate),
      endDate: toDateInput(project.endDate),
    });
  }

  protected hasError(control: ProjectFormControl): boolean {
    const target = this.form.controls[control];
    return target.invalid && (target.touched || target.dirty);
  }

  protected toggleLine(lineId: string, event: Event): void {
    const checked = (event.target as HTMLInputElement | null)?.checked ?? false;
    const next = new Set(this.selectedLineIds());
    if (checked) next.add(lineId);
    else next.delete(lineId);
    this.selectedLineIds.set(next);
  }

  protected submit(): void {
    if (this.busy()) return;
    this.dateRangeInvalid.set(false);
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    const startDate = parseDateInputToIso(value.startDate, 'start');
    const endDate = parseDateInputToIso(value.endDate, 'end');
    if (!startDate || !endDate || startDate >= endDate) {
      this.dateRangeInvalid.set(true);
      return;
    }
    const lineIds = this.regionLines()
      .map((line) => line.id)
      .filter((id) => this.selectedLineIds().has(id));
    this.submitted.emit({
      projectCode: value.projectCode.trim(),
      name: value.name.trim(),
      description: value.description.trim() || undefined,
      regionId: value.regionId,
      startDate,
      endDate,
      ...(this.project() ? {} : { transmissionLineIds: lineIds }),
    });
  }

  protected onCancel(event: Event): void {
    event.preventDefault();
    this.close();
  }

  protected close(): void {
    if (this.busy()) return;
    const dlg = this.dialog().nativeElement;
    if (dlg.open && typeof dlg.close === 'function') dlg.close();
    this.closed.emit();
  }
}

/** Mốc UTC của BE → `YYYY-MM-DD` theo giờ Việt Nam cho ô ngày. */
const toDateInput = (iso: string | null): string => parseDisplayDateToIso(formatVietnamDate(iso));
