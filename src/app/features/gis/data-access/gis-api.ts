import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, timeout } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import {
  RegionLookup,
  SelectableAsset,
  SpatialTowerQueryRequest,
} from '../../../models/assets.models';
import { RegionsApi } from '../../towers/data-access/regions-api';

/** Tower marker from GET /gis/infrastructure (GisTowerDto). */
export interface GisTower {
  readonly id: string;
  readonly towerCode: string;
  readonly regionId: string;
  readonly towerType?: string;
  readonly address?: string;
  readonly latitude: number;
  readonly longitude: number;
  /** Tuyến của cột (GisTowerDto.TransmissionLineId); thiếu → undefined, không bịa. */
  readonly transmissionLineId?: string;
  /** Thứ tự cột trên tuyến (GisTowerDto.SequenceOrder); dùng đặt nhãn tuyến ở cột giữa. */
  readonly sequenceOrder?: number | null;
}

/** Tài sản mà lỗi được neo vào (BE-REQ-207). */
export type GisAssetType = 'Tower' | 'Span';

/** Anomaly from GET /gis/infrastructure (GisAnomalyDto) — gồm cả lỗi đã đóng (BE-REQ-207). */
export interface GisAnomalyFeature {
  readonly id: string;
  readonly anomalyId: string;
  readonly towerId?: string;
  readonly towerCode: string;
  readonly category: string;
  readonly severity: number;
  readonly latitude: number;
  readonly longitude: number;
  readonly status: string;
  readonly imageUrl?: string;
  readonly detectedAt?: string;
  /** BE-REQ-207: lỗi gắn cột hay khoảng cột; thiếu ở dữ liệu cũ → Tower khi có towerId. */
  readonly targetAssetType?: GisAssetType;
  readonly spanId?: string;
  readonly spanCode?: string;
  readonly transmissionLineId?: string;
  readonly anchorLatitude?: number;
  readonly anchorLongitude?: number;
}

/** Active alert from GET /gis/infrastructure (GisAlertDto). */
export interface GisAlert {
  readonly id: string;
  readonly anomalyId?: string;
  readonly towerId?: string;
  readonly towerCode?: string;
  readonly latitude: number;
  readonly longitude: number;
  readonly status: string;
  readonly priority: string;
  readonly title: string;
  readonly triggeredAt: string;
}

/** Tuyến dây từ GET /gis/infrastructure (GisLineDto, BE-REQ-201). */
export interface GisLine {
  readonly id: string;
  readonly regionId: string;
  readonly lineCode: string;
  readonly name: string;
  readonly voltageKv?: number | null;
}

/** Khoảng cột active từ GET /gis/infrastructure (GisSpanDto); `coordinates` là các đỉnh `[lng, lat]` đã kiểm tra. */
export interface GisSpan {
  readonly id: string;
  readonly transmissionLineId: string;
  readonly spanCode: string;
  readonly sequenceOrder: number | null;
  readonly lengthMeters: number | null;
  readonly fromTowerId?: string;
  readonly toTowerId?: string;
  /** BE-REQ-207: số lỗi mở gắn trực tiếp khoảng cột và mức cao nhất (0–5, null khi không có). */
  readonly openAnomalyCount?: number;
  readonly maxSeverity?: number | null;
  readonly coordinates: readonly (readonly [number, number])[];
}

export interface GisDataSnapshot {
  readonly towers: readonly GisTower[];
  readonly lines: readonly GisLine[];
  readonly spans: readonly GisSpan[];
  readonly anomalies: readonly GisAnomalyFeature[];
  readonly alerts: readonly GisAlert[];
}

export interface GisDefectCategory {
  readonly categoryName: string;
  readonly isEmergencyClass: boolean;
}

export interface GisInfrastructureFilters {
  /** Region id; the backend narrows to that region (always within the caller's geographic scope). */
  readonly administrativeAreaId?: string;
}

@Injectable({
  providedIn: 'root',
})
export class GisApi {
  private readonly http = inject(HttpClient);
  private readonly regionsApi = inject(RegionsApi);
  private readonly baseUrl = environment.apiBaseUrl;

  /** All regions (GET /regions, every page). */
  getRegions(): Observable<readonly RegionLookup[]> {
    return this.regionsApi.getAll();
  }

  getDefectCategories(): Observable<readonly GisDefectCategory[]> {
    return this.http.get<unknown>(`${this.baseUrl}/defect-categories`).pipe(
      timeout(15000),
      map((response) => {
        const data = unwrapApiData<unknown>(response);
        if (!Array.isArray(data)) throw new Error('Invalid defect categories response');
        return data.map((entry) => {
          const item = record(entry);
          return {
            categoryName: stringValue(item['categoryName']),
            isEmergencyClass: item['isEmergencyClass'] === true,
          };
        });
      }),
    );
  }

  /** GET /gis/infrastructure: towers, open anomalies and active alerts. */
  getAllGisData(filters: GisInfrastructureFilters = {}): Observable<GisDataSnapshot> {
    const params: Record<string, string> = {};
    if (filters.administrativeAreaId) params['administrativeAreaId'] = filters.administrativeAreaId;
    return this.http.get<unknown>(`${this.baseUrl}/gis/infrastructure`, { params }).pipe(
      timeout(15000),
      map((response) => {
        const data = record(unwrapApiData<unknown>(response));
        if (!Array.isArray(data['towers'])) throw new Error('Invalid GIS infrastructure response');
        return {
          towers: data['towers']
            .map(normalizeGisTower)
            .filter((tower) => tower.id && validCoordinates(tower.latitude, tower.longitude)),
          lines: arrayOf(data['lines'])
            .map(normalizeGisLine)
            .filter((line) => line.id),
          spans: arrayOf(data['spans']).flatMap(normalizeGisSpan),
          anomalies: arrayOf(data['anomalies'])
            .map(normalizeGisAnomaly)
            .filter((item) => item.id && validCoordinates(item.latitude, item.longitude)),
          alerts: arrayOf(data['alerts'])
            .map(normalizeGisAlert)
            .filter((item) => item.id && validCoordinates(item.latitude, item.longitude)),
        };
      }),
    );
  }

  /** POST /towers/spatial-query: towers inside a GeoJSON polygon (closed [lng, lat] ring). */
  spatialQuery(request: SpatialTowerQueryRequest): Observable<readonly SelectableAsset[]> {
    return this.http.post<unknown>(`${this.baseUrl}/towers/spatial-query`, request).pipe(
      map((response) => {
        const data = unwrapApiData<unknown>(response);
        const items = Array.isArray(data) ? data : arrayOf(record(data)['towers']);
        return items.map(normalizeSpatialTower).filter((tower) => tower.towerId);
      }),
    );
  }
}

export function isPointInPolygon(
  point: { lat: number; lng: number },
  polygonCoords: readonly (readonly [number, number])[],
): boolean {
  const x = point.lng;
  const y = point.lat;
  let inside = false;
  for (let i = 0, j = polygonCoords.length - 1; i < polygonCoords.length; j = i++) {
    const xi = polygonCoords[i][0];
    const yi = polygonCoords[i][1];
    const xj = polygonCoords[j][0];
    const yj = polygonCoords[j][1];
    const intersect = yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' ? (value as Record<string, unknown>) : {};

const arrayOf = (value: unknown): readonly unknown[] => (Array.isArray(value) ? value : []);

const stringValue = (value: unknown, fallback = '') =>
  value === undefined || value === null ? fallback : String(value);

const optionalString = (value: unknown): string | undefined => stringValue(value) || undefined;

const numberValue = (value: unknown, fallback = 0): number => {
  if (value === undefined || value === null || value === '') return fallback;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

/** TowerDto/GisTowerDto report 0,0 when a tower has no geometry; such points are not drawable. */
const validCoordinates = (latitude: number, longitude: number): boolean =>
  Number.isFinite(latitude) &&
  Number.isFinite(longitude) &&
  latitude >= -90 &&
  latitude <= 90 &&
  longitude >= -180 &&
  longitude <= 180 &&
  !(latitude === 0 && longitude === 0);

const normalizeGisTower = (item: unknown): GisTower => {
  const source = record(item);
  return {
    id: stringValue(source['id']),
    towerCode: stringValue(source['code'] ?? source['towerCode']),
    regionId: stringValue(source['regionId']),
    towerType: optionalString(source['towerType']),
    address: optionalString(source['address']),
    latitude: numberValue(source['latitude'], Number.NaN),
    longitude: numberValue(source['longitude'], Number.NaN),
    transmissionLineId: optionalString(source['transmissionLineId']),
    sequenceOrder: optionalNumber(source['sequenceOrder']),
  };
};

const normalizeGisLine = (item: unknown): GisLine => {
  const source = record(item);
  return {
    id: stringValue(source['id']),
    regionId: stringValue(source['regionId']),
    lineCode: stringValue(source['lineCode']),
    name: stringValue(source['name']),
    voltageKv: optionalNumber(source['voltageKv']),
  };
};

/** BE-REQ-207: `targetAssetType` Tower|Span; dữ liệu cũ thiếu field → Tower (lỗi khi đó luôn gắn cột). */
const readAssetType = (value: unknown): GisAssetType =>
  stringValue(value) === 'Span' ? 'Span' : 'Tower';

/** Tọa độ neo tài sản (anchor*); thiếu → undefined, không tự tính từ GPS thô. */
const optionalCoordinate = (value: unknown): number | undefined =>
  optionalNumber(value) ?? undefined;

const optionalNumber = (value: unknown): number | null => {
  const parsed = numberValue(value, Number.NaN);
  return Number.isFinite(parsed) ? parsed : null;
};

/** Đỉnh `[lng, lat]` (BE trả `[X, Y]`); trả `null` nếu không vẽ được. */
const readLngLat = (pair: unknown): readonly [number, number] | null => {
  if (!Array.isArray(pair) || pair.length < 2) return null;
  const longitude = numberValue(pair[0], Number.NaN);
  const latitude = numberValue(pair[1], Number.NaN);
  return validCoordinates(latitude, longitude) ? [longitude, latitude] : null;
};

/**
 * GisSpanDto → khoảng cột vẽ được. Bỏ cả khoảng nếu thiếu id, có đỉnh hỏng hoặc < 2 đỉnh:
 * vẽ một phần đường sẽ cho hình tuyến sai lệch so với thực địa.
 */
export const normalizeGisSpan = (item: unknown): GisSpan[] => {
  const source = record(item);
  const id = stringValue(source['id']);
  const rawCoordinates = arrayOf(source['coordinates']);
  const coordinates = rawCoordinates.map(readLngLat);
  const allValid = coordinates.every((point) => point !== null);
  if (!id || rawCoordinates.length < 2 || !allValid) return [];
  return [
    {
      id,
      transmissionLineId: stringValue(source['transmissionLineId']),
      spanCode: stringValue(source['spanCode']),
      sequenceOrder: optionalNumber(source['sequenceOrder']),
      lengthMeters: optionalNumber(source['lengthMeters']),
      fromTowerId: optionalString(source['fromTowerId']),
      toTowerId: optionalString(source['toTowerId']),
      openAnomalyCount: numberValue(source['openAnomalyCount']),
      maxSeverity: optionalNumber(source['maxSeverity']),
      coordinates: coordinates as (readonly [number, number])[],
    },
  ];
};

const normalizeGisAnomaly = (item: unknown): GisAnomalyFeature => {
  const source = record(item);
  const anomalyId = stringValue(source['anomalyId'] ?? source['id']);
  return {
    id: stringValue(source['id'] ?? anomalyId),
    anomalyId,
    towerId: optionalString(source['towerId']),
    towerCode: stringValue(source['towerCode']),
    category: stringValue(source['category']),
    severity: numberValue(source['severity']),
    latitude: numberValue(source['latitude'], Number.NaN),
    longitude: numberValue(source['longitude'], Number.NaN),
    status: stringValue(source['status']),
    imageUrl: optionalString(source['imageUrl']),
    detectedAt: optionalString(source['detectedAt']),
    targetAssetType: readAssetType(source['targetAssetType']),
    spanId: optionalString(source['spanId']),
    spanCode: optionalString(source['spanCode']),
    transmissionLineId: optionalString(source['transmissionLineId']),
    anchorLatitude: optionalCoordinate(source['anchorLatitude']),
    anchorLongitude: optionalCoordinate(source['anchorLongitude']),
  };
};

const normalizeGisAlert = (item: unknown): GisAlert => {
  const source = record(item);
  return {
    id: stringValue(source['id']),
    anomalyId: optionalString(source['anomalyId']),
    towerId: optionalString(source['towerId']),
    towerCode: optionalString(source['towerCode']),
    latitude: numberValue(source['latitude'], Number.NaN),
    longitude: numberValue(source['longitude'], Number.NaN),
    status: stringValue(source['status']),
    priority: stringValue(source['priority']),
    title: stringValue(source['title']),
    triggeredAt: stringValue(source['triggeredAt']),
  };
};

/** SpatialTowerDto { towerId, towerCode, regionId, latitude, longitude } → mission target candidate. */
const normalizeSpatialTower = (item: unknown): SelectableAsset => {
  const source = record(item);
  const code = stringValue(source['towerCode'] ?? source['code']);
  return {
    towerId: stringValue(source['towerId'] ?? source['id']),
    code,
    name: code,
    latitude: numberValue(source['latitude']),
    longitude: numberValue(source['longitude']),
  };
};
