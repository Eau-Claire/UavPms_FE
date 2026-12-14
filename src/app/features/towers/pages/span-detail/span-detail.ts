import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'app-span-detail',
  template: '',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SpanDetail {
  readonly id = input.required<string>();
  readonly from = input<string>();
}
