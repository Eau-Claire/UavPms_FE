import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, of, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { isValidCoordinate } from '../../../shared/gis/local-gis';
import {
  asRecord,
  readArray,
  readFirstString,
  readNumber,
  readOptionalNumber,
  readOptionalString,
  readString,
} from '../../../shared/utils';

export interface ProjectScopeTower {
  readonly id: string;
  readonly towerCode: string;
  readonly transmissionLineId: string | null;
  readonly sequenceOrder: number | null;
  readonly towerType: string | null;
  readonly address: string | null;
  readonly latitude: number;
  readonly longitude: number;
}

export interface ProjectScopeSpan {
  readonly id: string;
  readonly transmissionLineId: string;
  readonly coordinates: readonly (readonly [number, number])[];
}

export interface ProjectScopeSnapshot {
  readonly towers: readonly ProjectScopeTower[];
  readonly spans: readonly ProjectScopeSpan[];
}

const REQUEST_TIMEOUT_MS = 15_000;

const isDrawablePoint = (latitude: number, longitude: number): boolean =>
  isValidCoordinate(latitude, longitude) && !(latitude === 0 && longitude === 0);

const normalizeScopeTower = (entry: unknown): ProjectScopeTower => {
  const source = asRecord(entry);
  return {
    id: readString(source, 'id'),
    towerCode: readFirstString(source, ['towerCode', 'code']),
    transmissionLineId: readOptionalString(source, 'transmissionLineId'),
    sequenceOrder: readOptionalNumber(source, 'sequenceOrder'),
    towerType: readOptionalString(source, 'towerType'),
    address: readOptionalString(source, 'address'),
    latitude: readNumber(source, 'latitude', Number.NaN),
    longitude: readNumber(source, 'longitude', Number.NaN),
  };
};

const readLngLat = (pair: unknown): readonly [number, number] | null => {
  if (!Array.isArray(pair) || pair.length < 2) return null;
  const longitude = Number(pair[0]);
  const latitude = Number(pair[1]);
  return isDrawablePoint(latitude, longitude) ? [longitude, latitude] : null;
};

const normalizeScopeSpan = (entry: unknown): ProjectScopeSpan[] => {
  const source = asRecord(entry);
  const id = readString(source, 'id');
  const rawCoordinates = readArray(source?.['coordinates']);
  if (!id || rawCoordinates.length < 2) return [];
  const coordinates = rawCoordinates.map(readLngLat);
  if (coordinates.some((point) => point === null)) return [];
  return [
    {
      id,
      transmissionLineId: readString(source, 'transmissionLineId'),
      coordinates: coordinates as (readonly [number, number])[],
    },
  ];
};

/**
 * Tải vị trí cột + khoảng cột thuộc một khu vực từ `GET /api/v1/gis/infrastructure`
 * phục vụ chọn phạm vi trên trang Tạo/Sửa Đợt kiểm tra.
 */
@Injectable({ providedIn: 'root' })
export class ProjectScopeApi {
  private readonly http = inject(HttpClient);
  private readonly url = `${environment.apiBaseUrl}/gis/infrastructure`;

  getRegionScope(regionId: string): Observable<ProjectScopeSnapshot> {
    if (!regionId) return of({ towers: [], spans: [] });
    const params = new HttpParams().set('administrativeAreaId', regionId);
    return this.http.get<unknown>(this.url, { params }).pipe(
      timeout(REQUEST_TIMEOUT_MS),
      map((response) => {
        const data = asRecord(unwrapApiData<unknown>(response));
        if (!data || !Array.isArray(data['towers'])) {
          throw new Error('Invalid GIS infrastructure response');
        }
        return {
          towers: readArray(data['towers'])
            .map(normalizeScopeTower)
            .filter((tower) => Boolean(tower.id)),
          spans: readArray(data['spans']).flatMap(normalizeScopeSpan),
        };
      }),
    );
  }
}
