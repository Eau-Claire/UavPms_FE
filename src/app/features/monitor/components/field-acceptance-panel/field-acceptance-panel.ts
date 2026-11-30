import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Auth } from '../../../../core/auth/auth';
import { Mission } from '../../../../models/missions.models';
import { DataState } from '../../../../shared/components/data-state/data-state';
import { confirmationClock, fieldMissionLink, missionsAwaitingMyConfirmation } from '../../data-access/field-dashboard';
import { PolledResource } from '../../data-access/polled-resource';

@Component({
  selector: 'app-field-acceptance-panel',
  imports: [RouterLink, DataState],
  templateUrl: './field-acceptance-panel.html',
  styleUrl: './field-acceptance-panel.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class FieldAcceptancePanel {
  private readonly auth = inject(Auth);
  private readonly now = confirmationClock();
  readonly missions = input.required<PolledResource<readonly Mission[]>>();
  protected readonly awaiting = computed(() =>
    missionsAwaitingMyConfirmation(this.missions().value() ?? [], this.auth.user()?.id, this.now()),
  );
  protected readonly link = fieldMissionLink;
}
