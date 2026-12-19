import { HttpClient, HttpEvent, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../../environments/environment';
import { unwrapApiData } from '../../../models/api.models';
import { asRecord, formatGpsPair, parseGpsCoordinates, readArray, readFirstNumber, readFirstString, readOptionalNumber, readString } from '../../../shared/utils';

export type AnalysisType =
  | 'DefectDetection'
  | 'HumanMotionDetection'
  | 'ObjectClassification'
  | 'AssetConditionAssessment'
  | 'General';

export interface StandaloneUploadRequest {
  readonly files: readonly File[];
  readonly analysisType?: AnalysisType;
  readonly notes?: string;
}

export interface DetectionBoundingBox {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface AiDetection {
  readonly id: string;
  readonly mediaId?: string;
  readonly title: string;
  readonly categoryCode: string;
  readonly description: string;
  readonly mediaType: 'image' | 'video';
  readonly timestampSeconds: number | null;
  readonly timestampLabel: string;
  readonly frameIndex: number | null;
  readonly gps: string;
  readonly latitude?: number | null;
  readonly longitude?: number | null;
  readonly tower: string;
  readonly missionName: string;
  readonly imageUrl: string;
  readonly sourceUrl?: string;
  readonly cropImageUrl?: string;
  readonly boundingBox?: DetectionBoundingBox;
  readonly severityWeight: number | null;
  readonly isEmergency: boolean;
  readonly status: 'Pending' | 'Evaluating' | 'Approved' | 'Confirmed' | 'Rejected' | string;
  readonly analystNotes?: string;
  readonly detectedAt: string;
}

export interface VideoTimelineMarker {
  readonly id: string;
  readonly detectionId: string;
  readonly timestampSeconds: number;
  readonly timestampLabel: string;
  readonly percent: number;
  readonly title: string;
  readonly isEmergency: boolean;
}

export interface AnalysisSessionResult {
  readonly id: string;
  readonly missionId?: string;
  readonly mediaId?: string;
  readonly status: string;
  readonly errorMessage?: string | null;
  readonly analysisType: AnalysisType;
  readonly notes?: string;
  readonly createdAt: string;
  readonly filesCount: number;
  readonly detections: readonly AiDetection[];
  readonly raw?: unknown;
}

@Injectable({
  providedIn: 'root',
})
export class AiAnalysisApi {
  private readonly http = inject(HttpClient);
  private readonly apiBaseUrl = environment.apiBaseUrl;

  uploadStandaloneAnalysis(request: StandaloneUploadRequest): Observable<HttpEvent<unknown>> {
    const formData = new FormData();
    request.files.forEach((file) => formData.append('files', file, file.name));
    formData.append('analysisType', request.analysisType ?? 'DefectDetection');
    if (request.notes?.trim()) {
      formData.append('notes', request.notes.trim());
    }

    return this.http.post<unknown>(`${this.apiBaseUrl}/ai-analysis/upload`, formData, {
      observe: 'events',
      reportProgress: true,
    });
  }

  getAnalysisResult(id: string): Observable<AnalysisSessionResult> {
    return this.http
      .get<unknown>(`${this.apiBaseUrl}/ai-analysis/${id}`)
      .pipe(map((response) => normalizeAnalysisResult(unwrapApiData(response), id)));
  }

  /** Lấy danh sách phát hiện khiếm khuyết thật của mission và lọc chặt theo mediaId của đợt tải lên. */
  getMissionDetections(
    missionId: string,
    mediaIds?: string | readonly string[],
    userMediaUrl?: string,
  ): Observable<readonly AiDetection[]> {
    const rawTargetIds = Array.isArray(mediaIds) ? mediaIds : mediaIds ? [mediaIds] : [];
    const targetIds = new Set(rawTargetIds.map((id) => String(id).trim()).filter(Boolean));

    return this.http.get<unknown>(`${this.apiBaseUrl}/missions/${missionId}/detections`).pipe(
      map((response) => {
        const unwrapped = unwrapApiData(response);
        const rec = Array.isArray(unwrapped) ? null : asRecord(unwrapped);
        const rawList = Array.isArray(unwrapped)
          ? unwrapped
          : readArray(pick(rec, 'items', 'detections', 'results', 'anomalies'));
        const flattened = flattenDetectionItems(rawList);
        const normalized = flattened.map((item, idx) => normalizeDetectionItem(item, idx, userMediaUrl));
        if (targetIds.size > 0) {
          return normalized.filter((det) => Boolean(det.mediaId) && targetIds.has(det.mediaId!));
        }
        return normalized;
      }),
    );
  }

  /**
   * Re-analyze an existing mission media on Cloud (`POST /missions/{missionId}/ai-analysis/from-media/{mediaId}`).
   */
  reanalyzeMissionMedia(
    missionId: string,
    mediaId: string,
    options?: { analysisType?: AnalysisType; preferredModel?: string; notes?: string },
  ): Observable<unknown> {
    let params = new HttpParams()
      .set('analysisType', options?.analysisType ?? 'General')
      .set('preferredModel', options?.preferredModel ?? 'SERVER');
    if (options?.notes?.trim()) {
      params = params.set('notes', options.notes.trim());
    }
    return this.http
      .post<unknown>(`${this.apiBaseUrl}/missions/${missionId}/ai-analysis/from-media/${mediaId}`, {}, { params })
      .pipe(map((response) => unwrapApiData(response)));
  }
}

const pick = (source: Record<string, unknown> | null, ...keys: string[]) =>
  keys.map((key) => source?.[key]).find((value) => value !== undefined && value !== null);

const parseFiniteNumber = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const parseTimestampSeconds = (value: unknown): number | null => {
  const direct = parseFiniteNumber(value);
  if (direct !== null) return direct;
  const text = typeof value === 'string' ? value : '';
  const match = /(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/.exec(text);
  if (!match) return null;
  const hours = Number(match[1] ?? 0);
  const minutes = Number(match[2] ?? 0);
  const seconds = Number(match[3] ?? 0);
  return hours * 3600 + minutes * 60 + seconds;
};

const formatTime = (seconds: number): string => {
  const total = Math.max(0, Math.floor(seconds));
  const minutes = Math.floor(total / 60);
  const remaining = total % 60;
  return `${minutes.toString().padStart(2, '0')}:${remaining.toString().padStart(2, '0')}`;
};

const hasDetectionSignal = (rec: Record<string, unknown>): boolean =>
  Boolean(
    pick(
      rec,
      'confidence',
      'score',
      'confidenceScore',
      'conf',
      'boundingBox',
      'boundingBoxJson',
      'box',
      'bbox',
      'rawBoundingBox',
      'categoryCode',
      'defectType',
      'categoryName',
      'className',
      'label',
      'title',
    ),
  );

/** Làm phẳng danh sách nếu BE trả lồng anomalies/detections trong từng item và loại bỏ wrapper run rỗng. */
const flattenDetectionItems = (items: readonly unknown[]): readonly Record<string, unknown>[] => {
  const result: Record<string, unknown>[] = [];
  for (const item of items) {
    const rec = asRecord(item);
    if (!rec) continue;

    const nested = Array.isArray(rec['anomalies'])
      ? rec['anomalies']
      : Array.isArray(rec['detections'])
        ? rec['detections']
        : null;

    if (nested) {
      const parentMediaId = pick(rec, 'mediaId', 'uavMediaId');
      for (const child of nested) {
        const childRec = asRecord(child);
        if (!childRec) continue;
        result.push({
          ...childRec,
          mediaId: childRec['mediaId'] ?? childRec['uavMediaId'] ?? parentMediaId,
        });
      }
      continue;
    }

    const isRunWrapperWithoutDetection =
      ('runId' in rec || 'executionLocation' in rec || 'analysisType' in rec) &&
      !hasDetectionSignal(rec);
    if (!isRunWrapperWithoutDetection) {
      result.push(rec);
    }
  }
  return result;
};

export const normalizeBoundingBox = (value: unknown): DetectionBoundingBox | undefined => {
  if (typeof value === 'string' && value.trim()) {
    try {
      value = JSON.parse(value);
    } catch {
      return undefined;
    }
  }

  let coords: [number, number, number, number];
  if (Array.isArray(value)) {
    if (value.length < 4) return undefined;
    coords = [
      parseFiniteNumber(value[0]) ?? 0,
      parseFiniteNumber(value[1]) ?? 0,
      parseFiniteNumber(value[2]) ?? 0,
      parseFiniteNumber(value[3]) ?? 0,
    ];
  } else {
    const source = asRecord(value);
    if (!source) return undefined;
    coords = [
      readFirstNumber(source, ['x', 'left']),
      readFirstNumber(source, ['y', 'top']),
      readFirstNumber(source, ['width', 'w']),
      readFirstNumber(source, ['height', 'h']),
    ];
  }

  let [x, y, width, height] = coords;

  if (width <= 0 || height <= 0) return undefined;

  if (x <= 1 && y <= 1 && width <= 1 && height <= 1) {
    x *= 100;
    y *= 100;
    width *= 100;
    height *= 100;
  }

  const clampPercent = (n: number): number => Math.max(0, Math.min(100, n));
  const clampedX = clampPercent(x);
  const clampedY = clampPercent(y);
  const clampedWidth = Math.min(100 - clampedX, clampPercent(width));
  const clampedHeight = Math.min(100 - clampedY, clampPercent(height));
  if (clampedWidth <= 0 || clampedHeight <= 0) return undefined;

  return { x: clampedX, y: clampedY, width: clampedWidth, height: clampedHeight };
};

export function extractCropDataUrl(
  sourceUrl: string,
  box: { x: number; y: number; width: number; height: number },
): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const imgWidth = img.naturalWidth || 800;
        const imgHeight = img.naturalHeight || 600;

        const sx = Math.max(0, (box.x / 100) * imgWidth);
        const sy = Math.max(0, (box.y / 100) * imgHeight);
        const sw = Math.min(imgWidth - sx, (box.width / 100) * imgWidth);
        const sh = Math.min(imgHeight - sy, (box.height / 100) * imgHeight);

        canvas.width = Math.max(64, sw);
        canvas.height = Math.max(64, sh);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.9));
          return;
        }
      } catch {
        // Fallback
      }
      resolve(sourceUrl);
    };
    img.onerror = () => resolve(sourceUrl);
    img.src = sourceUrl;
  });
}

export function captureVideoFrameAtTime(videoUrl: string, seconds: number): Promise<string> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = videoUrl;
    video.onloadedmetadata = () => {
      const dur = video.duration || 60;
      video.currentTime = Math.min(seconds, Math.max(0.1, dur - 0.5));
    };
    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(640, video.videoWidth || 640);
        canvas.height = Math.min(360, video.videoHeight || 360);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
          return;
        }
      } catch {
        // Fallback
      }
      resolve('/images/defect-preview-frame.png');
    };
    video.onerror = () => resolve('/images/defect-preview-frame.png');
  });
}

const VIDEO_URL_RE = /\.(mp4|mov|avi|webm|mkv)(\?|$)/i;

export const normalizeDetectionItem = (item: unknown, _index: number, userMediaUrl?: string): AiDetection => {
  const source = asRecord(item);
  const timestampSec = parseTimestampSeconds(pick(source, 'timestampSeconds', 'timestamp', 'timeOffset', 'videoTimestamp'));
  const rawMediaType = readFirstString(source, ['mediaType', 'kind', 'type']).toLowerCase();
  const sourceUrl = readFirstString(source, ['sourceUrl', 'fileUrl', 'mediaUrl'], userMediaUrl ?? '');
  const mediaType: 'image' | 'video' =
    rawMediaType.includes('video') || timestampSec !== null || VIDEO_URL_RE.test(sourceUrl) ? 'video' : 'image';
  const rawImgUrl = readFirstString(source, ['frameImageUrl', 'frameUrl', 'imageUrl', 'thumbnailUrl', 'fileUrl', 'mediaUrl'], userMediaUrl || '');
  const imgUrl = VIDEO_URL_RE.test(rawImgUrl) ? '' : rawImgUrl;

  const rawPriority = readFirstString(source, ['priority', 'severity', 'severityWeight']).toLowerCase();
  const isEmergency = Boolean(pick(source, 'isEmergency', 'isEmergencyClass')) || rawPriority === 'critical' || rawPriority === 'high';
  const frameIdx = readOptionalNumber(source, 'frameIndex') ?? readOptionalNumber(source, 'frameNumber');
  const explicitTsLabel = readFirstString(source, ['timestampLabel']);
  const timestampLabel = explicitTsLabel || (timestampSec !== null ? formatTime(timestampSec) : '');
  const coords = parseGpsCoordinates(
    pick(source, 'gps', 'coordinates', 'location'),
    pick(source, 'latitude', 'captureLatitude', 'lat'),
    pick(source, 'longitude', 'captureLongitude', 'lng'),
  );

  return {
    id: readFirstString(source, ['id', 'detectionId', 'trackId', 'anomalyId']),
    mediaId: readFirstString(source, ['mediaId', 'uavMediaId']) || undefined,
    title: readFirstString(source, ['title', 'defectType', 'categoryName', 'className', 'label', 'name']),
    categoryCode: readFirstString(source, ['categoryCode', 'code', 'alertType']),
    description: readFirstString(source, ['description', 'categoryDescription']),
    mediaType,
    timestampSeconds: timestampSec,
    timestampLabel,
    frameIndex: frameIdx ?? null,
    gps: formatGpsPair(coords),
    latitude: coords?.lat ?? null,
    longitude: coords?.lng ?? null,
    tower: readFirstString(source, ['tower', 'towerCode', 'poleId']),
    missionName: readFirstString(source, ['missionName', 'missionCode']),
    imageUrl: imgUrl,
    sourceUrl: sourceUrl || undefined,
    cropImageUrl: readFirstString(source, ['cropImageUrl', 'cropUrl'], imgUrl),
    boundingBox: normalizeBoundingBox(pick(source, 'boundingBox', 'boundingBoxJson', 'box', 'rawBoundingBox', 'bbox')),
    severityWeight: readOptionalNumber(source, 'severityWeight') ?? readOptionalNumber(source, 'severity'),
    isEmergency,
    status: readFirstString(source, ['status', 'reviewStatus', 'validationStatus']),
    analystNotes: readString(source, 'analystNotes'),
    detectedAt: readFirstString(source, ['detectedAt', 'createdAt', 'timestamp', 'triggeredAt']),
  };
};

export const normalizeAnalysisResult = (value: unknown, fallbackId: string): AnalysisSessionResult => {
  const source = asRecord(value);
  const detectionsRaw = pick(source, 'detections', 'items', 'results', 'anomalies', 'defects', 'predictions');
  const detections = readArray(detectionsRaw).map((item, idx) => normalizeDetectionItem(item, idx));

  return {
    id: readFirstString(source, ['id', 'sessionId', 'analysisId'], fallbackId),
    missionId: readFirstString(source, ['missionId']) || undefined,
    mediaId: readFirstString(source, ['mediaId']) || undefined,
    status: readFirstString(source, ['status', 'state']),
    errorMessage: readFirstString(source, ['errorMessage']) || null,
    analysisType: readFirstString(source, ['analysisType', 'type']) as AnalysisType,
    notes: readFirstString(source, ['notes', 'description']),
    createdAt: readFirstString(source, ['createdAt', 'timestamp', 'date']),
    filesCount: Array.isArray(source?.['files']) ? source['files'].length : (readOptionalNumber(source, 'filesCount') ?? 0),
    detections,
    raw: value,
  };
};
