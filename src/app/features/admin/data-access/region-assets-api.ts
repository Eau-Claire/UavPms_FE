import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, reduce } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { DroneReadinessStatus, resolveDroneReadiness } from '../../../models/drone-management.models';
import { asRecord, readArray, readOptionalBoolean, readOptionalNumber, readOptionalString, readPaginationMeta, readString } from '../../../shared/utils';

export interface RegionTower {
  readonly id: string;
  readonly code: string;
  readonly lineId: string | null;
  readonly lineCode: string | null;
  readonly order: number | null;
  readonly towerType: string | null;
  readonly address: string | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly isActive: boolean | null;
}

export interface RegionDrone {
  readonly id: string;
  readonly code: string;
  readonly name: string | null;
  readonly model: string | null;
  readonly serialNumber: string | null;
  readonly operationalStatus: string | null;
  readonly technicalHealth: string | null;
  readonly isActive: boolean | null;
  readonly readiness: DroneReadinessStatus;
  readonly lastInspectionCompletedAt: string | null;
}

const PAGE_SIZE = 100;

@Injectable({ providedIn: 'root' })
export class RegionAssetsApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  towers(regionId: string) {
    const fetch = (page: number) => this.http.get<unknown>(`${this.base}/towers`, {
      params: new HttpParams().set('regionId', regionId).set('page', page).set('pageSize', PAGE_SIZE),
    }).pipe(map((response) => {
      const data = asRecord(unwrapApiData(response));
      const rows = readArray(data?.['items']);
      const towers = rows.map((item): RegionTower => {
        const row = asRecord(item);
        return {
          id: readString(row, 'id'), code: readString(row, 'towerCode'),
          lineId: readOptionalString(row, 'transmissionLineId'),
          lineCode: readOptionalString(row, 'transmissionLineCode'),
          order: readOptionalNumber(row, 'sequenceOrder'),
          towerType: readOptionalString(row, 'towerType'),
          address: readOptionalString(row, 'address'),
          latitude: readOptionalNumber(row, 'latitude'), longitude: readOptionalNumber(row, 'longitude'),
          isActive: readOptionalBoolean(row, 'isActive'),
        };
      }).filter((tower) => !!tower.id);
      return { towers, ...readPaginationMeta(data?.['pagination'], page, PAGE_SIZE, rows.length) };
    }));
    return fetch(1).pipe(
      expand((result) => result.page < result.totalPages ? fetch(result.page + 1) : EMPTY),
      reduce((towers, result) => [...towers, ...result.towers], [] as RegionTower[]),
    );
  }

  drones(regionId: string) {
    return this.http.get<unknown>(`${this.base}/drones`, {
      params: new HttpParams().set('regionId', regionId).set('detailed', true),
    }).pipe(map((response) => readArray(unwrapApiData(response)).map((item): RegionDrone => {
      const row = asRecord(item);
      const lastInspection = asRecord(row?.['lastTechnicalInspection']);
      const technicalHealth = readOptionalString(row, 'technicalHealth');
      const inspectionStatus = readOptionalString(lastInspection, 'status');
      const inspectionHealth = readOptionalString(lastInspection, 'health');
      return {
        id: readString(row, 'id'),
        code: readString(row, 'code') || readString(row, 'droneCode'),
        name: readOptionalString(row, 'name'),
        model: readOptionalString(row, 'model'),
        serialNumber: readOptionalString(row, 'serialNumber'),
        operationalStatus: readOptionalString(row, 'operationalStatus'),
        technicalHealth,
        isActive: readOptionalBoolean(row, 'isActive'),
        readiness: resolveDroneReadiness({ technicalHealth, health: inspectionHealth, status: inspectionStatus }),
        lastInspectionCompletedAt: readOptionalString(lastInspection, 'completedAt'),
      };
    }).filter((drone) => !!drone.id)));
  }
}
