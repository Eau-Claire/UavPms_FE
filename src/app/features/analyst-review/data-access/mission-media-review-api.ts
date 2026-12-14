import { HttpClient, HttpContext } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { SKIP_BACKEND_FALLBACK_RETRY } from '../../../core/http/backend-fallback-interceptor';
import { unwrapApiData } from '../../../models/api.models';
import { asRecord, readFirstString, readOptionalNumber, readOptionalString } from '../../../shared/utils';
import { trustedMediaUrl } from '../../../shared/utils/trusted-media-url';

export interface MediaDetectionLink {
  readonly id: string;
  readonly code: string | null;
  readonly name: string | null;
  readonly towerCode?: string | null;
  readonly spanCode?: string | null;
}

export interface ReviewMedia {
  readonly id: string;
  readonly kind: 'image' | 'video' | null;
  readonly fileUrl: string | null;
  readonly aiProcessingStatus: string | null;
  readonly reviewStatus: string | null;
  readonly parentMediaId: string | null;
  readonly timestampSeconds: number | null;
  readonly detectedCount: number | null;
  readonly detections?: readonly MediaDetectionLink[];
  readonly fileName?: string | null;
  readonly towerCode?: string | null;
  readonly spanCode?: string | null;
  readonly createdAt?: string | null;
}

interface ManualFields {
  readonly categoryCode: string;
  readonly severity: 'Normal' | 'Emergency';
  readonly description: string;
  readonly boundingBox?: string;
}

export type ManualAnomalyRequest = ManualFields & (
  { readonly targetAssetType: 'Tower'; readonly towerId: string; readonly spanId?: never } |
  { readonly targetAssetType: 'Span'; readonly spanId: string; readonly towerId?: never }
);

@Injectable({ providedIn: 'root' })
export class MissionMediaReviewApi {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiBaseUrl;

  list(missionId: string): Observable<readonly ReviewMedia[]> {
    return this.http.get<unknown>(this.base + '/inspections/mission/' + encodeURIComponent(missionId)).pipe(
      map((response) => {
        const rows = unwrapApiData<unknown>(response);
        if (!Array.isArray(rows)) throw new Error('Danh sách tệp trả về không hợp lệ.');
        return rows.map(normalizeMedia);
      }),
    );
  }

  markClean(missionId: string, mediaId: string): Observable<unknown> {
    return this.http.post(this.mediaUrl(missionId, mediaId) + '/mark-clean', null);
  }

  capture(missionId: string, mediaId: string, file: Blob, timestampSeconds: number): Observable<unknown> {
    const form = new FormData();
    form.append('file', file, 'frame.jpg');
    form.append('timestampSeconds', String(timestampSeconds));
    return this.http.post(this.mediaUrl(missionId, mediaId) + '/captured-frames', form, {
      context: new HttpContext().set(SKIP_BACKEND_FALLBACK_RETRY, true),
    });
  }

  createManual(missionId: string, mediaId: string, payload: ManualAnomalyRequest): Observable<unknown> {
    return this.http.post(this.mediaUrl(missionId, mediaId) + '/manual-anomalies', payload, {
      context: new HttpContext().set(SKIP_BACKEND_FALLBACK_RETRY, true),
    });
  }

  categories(): Observable<readonly { code: string; name: string }[]> {
    return this.http.get<unknown>(this.base + '/defect-categories').pipe(
      map((response) => {
        const data = unwrapApiData<unknown>(response);
        const rows: unknown = Array.isArray(data) ? data : asRecord(data)?.['items'];
        if (!Array.isArray(rows)) throw new Error('Danh mục khiếm khuyết trả về không hợp lệ.');
        return rows.flatMap((item: unknown) => {
          const row = asRecord(item);
          const code = readFirstString(row, ['categoryCode', 'code']);
          const name = readFirstString(row, ['categoryName', 'name']);
          if (!code || row?.['isActive'] === false) return [];
          return [{ code, name: name || code }];
        });
      }),
    );
  }

  private mediaUrl(missionId: string, mediaId: string): string {
    return this.base + '/missions/' + encodeURIComponent(missionId) + '/media/' + encodeURIComponent(mediaId);
  }
}

function normalizeMedia(value: unknown): ReviewMedia {
  const row = asRecord(value);
  const id = readFirstString(row, ['id']);
  if (!id) throw new Error('Máy chủ chưa trả mã tệp khảo sát.');
  const type = readOptionalString(row, 'mediaType')?.toLowerCase();
  let kind: ReviewMedia['kind'] = null;
  if (type === 'image' || type === 'video') kind = type;
  const defects = row?.['detectedAnomalies'];
  const fileName = readOptionalString(row, 'fileName');
  const towerCode = readOptionalString(row, 'towerCode');
  const spanCode = readOptionalString(row, 'spanCode');
  const createdAt = readOptionalString(row, 'createdAt');
  return {
    id,
    kind,
    fileUrl: trustedMediaUrl(readOptionalString(row, 'fileUrl')),
    aiProcessingStatus: readOptionalString(row, 'aiProcessingStatus'),
    reviewStatus: readOptionalString(row, 'reviewStatus'),
    parentMediaId: readOptionalString(row, 'parentMediaId'),
    timestampSeconds: readOptionalNumber(row, 'timestampSeconds'),
    detectedCount: Array.isArray(defects) ? defects.length : null,
    detections: Array.isArray(defects) ? defects.flatMap(normalizeDetectionLink) : undefined,
    ...(fileName ? { fileName } : {}),
    ...(towerCode ? { towerCode } : {}),
    ...(spanCode ? { spanCode } : {}),
    ...(createdAt ? { createdAt } : {}),
  };
}

function normalizeDetectionLink(value: unknown): MediaDetectionLink[] {
  const row = asRecord(value);
  const id = readOptionalString(row, 'id');
  if (!id || id === '00000000-0000-0000-0000-000000000000') return [];
  const towerCode = readOptionalString(row, 'towerCode');
  const spanCode = readOptionalString(row, 'spanCode');
  return [{
    id,
    code: readOptionalString(row, 'defectType'),
    name: readOptionalString(row, 'categoryName'),
    ...(towerCode ? { towerCode } : {}),
    ...(spanCode ? { spanCode } : {}),
  }];
}
