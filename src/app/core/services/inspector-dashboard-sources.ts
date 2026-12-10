import { inject } from '@angular/core';
import { DroneManagementApi } from '../../features/drones/data-access/drone-management-api';
import { MissionsApi } from '../../features/missions/data-access/missions-api';

/** Compose existing authorized APIs for the field dashboard without a feature-to-feature import. */
export function injectInspectorDashboardSources() {
  return { missions: inject(MissionsApi), drones: inject(DroneManagementApi) };
}
