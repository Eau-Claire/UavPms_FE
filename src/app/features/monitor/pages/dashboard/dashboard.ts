import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Auth } from '../../../../core/auth/auth';
import { roleFamily } from '../../../../core/auth/roles';
import { AnalystHome } from '../../components/analyst-home/analyst-home';
import { InspectorHome } from '../../components/inspector-home/inspector-home';
import { TechnicianHome } from '../../components/technician-home/technician-home';
import { OperationsDashboard } from './operations-dashboard';

@Component({
  selector: 'app-dashboard',
  imports: [AnalystHome, InspectorHome, TechnicianHome, OperationsDashboard],
  templateUrl: './dashboard.html',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class Dashboard {
  protected readonly family = roleFamily(inject(Auth).user()?.role);
}
