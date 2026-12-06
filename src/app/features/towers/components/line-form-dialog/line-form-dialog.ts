import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, input, OnInit, output, viewChild } from '@angular/core';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RegionLookup } from '../../../../models/assets.models';
import { TransmissionLineSummary, TransmissionLineUpdateRequest } from '../../../../models/lines.models';
import { LINE_VOLTAGE_KV } from '../../data-access/lines-api';

type LineFormControl = 'regionId' | 'lineCode' | 'name' | 'description';

/** Độ dài cột DB `TransmissionLines` (BE-REQ-201 §4.4). */
const MAX_LINE_CODE_LENGTH = 50;
const MAX_LINE_NAME_LENGTH = 150;
const MAX_LINE_DESCRIPTION_LENGTH = 500;

/** Form `POST /lines` và `PUT /lines/{id}`; trang cha gửi request. Điện áp cố định 110kV. */
@Component({
  selector: 'app-line-form-dialog',
  imports: [ReactiveFormsModule],
  templateUrl: './line-form-dialog.html',
  styleUrl: '../tower-form-dialog/tower-form-dialog.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LineFormDialog implements OnInit {
  private readonly fb = inject(FormBuilder);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  readonly line = input<TransmissionLineSummary | null>(null);
  readonly regions = input.required<readonly RegionLookup[]>();
  readonly busy = input(false);
  readonly errorMessage = input('');
  readonly submitted = output<TransmissionLineUpdateRequest>();
  readonly closed = output<void>();

  protected readonly voltageKv = LINE_VOLTAGE_KV;
  protected readonly maxCode = MAX_LINE_CODE_LENGTH;
  protected readonly maxName = MAX_LINE_NAME_LENGTH;
  protected readonly maxDescription = MAX_LINE_DESCRIPTION_LENGTH;

  protected readonly form = this.fb.group({
    regionId: this.fb.nonNullable.control('', Validators.required),
    lineCode: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(MAX_LINE_CODE_LENGTH)]),
    name: this.fb.nonNullable.control('', [Validators.required, Validators.maxLength(MAX_LINE_NAME_LENGTH)]),
    description: this.fb.nonNullable.control('', Validators.maxLength(MAX_LINE_DESCRIPTION_LENGTH)),
    isActive: this.fb.nonNullable.control(true),
  });

  constructor() {
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      if (typeof dialog.showModal === 'function' && !dialog.open) dialog.showModal();
      else dialog.setAttribute('open', '');
    });
  }

  ngOnInit(): void {
    const line = this.line();
    if (!line) return;
    this.form.reset({
      regionId: line.regionId,
      lineCode: line.lineCode,
      name: line.name,
      description: line.description ?? '',
      isActive: line.isActive !== false,
    });
  }

  protected hasError(control: LineFormControl): boolean {
    const target = this.form.controls[control];
    return target.invalid && (target.touched || target.dirty);
  }

  protected submit(): void {
    if (this.busy()) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      return;
    }
    const value = this.form.getRawValue();
    this.submitted.emit({
      regionId: value.regionId,
      lineCode: value.lineCode.trim(),
      name: value.name.trim(),
      voltageKv: LINE_VOLTAGE_KV,
      description: value.description.trim() || undefined,
      isActive: value.isActive,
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
