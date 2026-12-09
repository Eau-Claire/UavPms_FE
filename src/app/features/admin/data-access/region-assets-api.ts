import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { EMPTY, expand, map, reduce } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { asRecord, readArray, readOptionalNumber, readOptionalString, readPaginationMeta, readString } from '../../../shared/utils';

export interface RegionTower {
  readonly id: string;
  readonly code: string;
  readonly lineId: string | null;
  readonly order: number | null;
  readonly latitude: number | null;
  readonly longitude: number | null;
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
          order: readOptionalNumber(row, 'sequenceOrder'),
          latitude: readOptionalNumber(row, 'latitude'), longitude: readOptionalNumber(row, 'longitude'),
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
    }).pipe(map((response) => readArray(unwrapApiData(response)).map((item) => {
      const row = asRecord(item);
      return { id: readString(row, 'id'), code: readString(row, 'code') || readString(row, 'droneCode') };
    }).filter((drone) => !!drone.id)));
  }
}
