export interface ParsedGpsCoordinates {
  readonly lat: number;
  readonly lng: number;
}

const isValidWgs84 = (lat: number, lng: number): boolean => {
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  // Loại tọa độ (0, 0) mặc định khi chưa có GPS thật.
  if (lat === 0 && lng === 0) return false;
  return true;
};

const readCoord = (value: unknown): number | null => {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) return null;
    const parsed = Number(trimmed);
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
};

const fromObject = (obj: Record<string, unknown>): ParsedGpsCoordinates | null => {
  const lat = readCoord(obj['lat'] ?? obj['latitude'] ?? obj['Lat'] ?? obj['Latitude']);
  const lng = readCoord(obj['lng'] ?? obj['lon'] ?? obj['longitude'] ?? obj['Lng'] ?? obj['Longitude']);
  if (lat === null || lng === null || !isValidWgs84(lat, lng)) return null;
  return { lat, lng };
};

/**
 * Đọc tọa độ GPS từ nhiều định dạng BE trả về:
 * - object `{ lat, lng }` hoặc `{ latitude, longitude }`
 * - chuỗi JSON `'{"lat":20.8,"lng":106.6}'`
 * - chuỗi `"20.8, 106.6"` hoặc `"20.8; 106.6"`
 * - cặp số tách rời `(fallbackLat, fallbackLng)`
 */
export function parseGpsCoordinates(
  raw: unknown,
  fallbackLat?: unknown,
  fallbackLng?: unknown,
): ParsedGpsCoordinates | null {
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const parsed = fromObject(raw as Record<string, unknown>);
    if (parsed) return parsed;
  }

  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
      try {
        const json = JSON.parse(trimmed) as unknown;
        if (json && typeof json === 'object' && !Array.isArray(json)) {
          const parsed = fromObject(json as Record<string, unknown>);
          if (parsed) return parsed;
        }
      } catch {
        // Không phải JSON hợp lệ, thử tách theo dấu phẩy/chấm phẩy bên dưới.
      }
    }

    const parts = trimmed.split(/[;,]+/).map((p) => p.trim()).filter(Boolean);
    if (parts.length >= 2) {
      const lat = readCoord(parts[0]);
      const lng = readCoord(parts[1]);
      if (lat !== null && lng !== null && isValidWgs84(lat, lng)) {
        return { lat, lng };
      }
    }
  }

  const lat = readCoord(fallbackLat);
  const lng = readCoord(fallbackLng);
  if (lat !== null && lng !== null && isValidWgs84(lat, lng)) {
    return { lat, lng };
  }
  return null;
}

export const GPS_COORD_DECIMALS = 5;

export function formatGpsCoordinate(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value)) return '—';
  return value.toFixed(GPS_COORD_DECIMALS);
}

export function formatGpsCoordinates(
  lat: number | null | undefined,
  lng: number | null | undefined,
): string {
  if (
    lat === null ||
    lat === undefined ||
    !Number.isFinite(lat) ||
    lng === null ||
    lng === undefined ||
    !Number.isFinite(lng)
  ) {
    return '—';
  }
  return `${lat.toFixed(GPS_COORD_DECIMALS)}, ${lng.toFixed(GPS_COORD_DECIMALS)}`;
}

export function formatGpsPair(coords: ParsedGpsCoordinates | null): string {
  if (!coords) return '';
  return `${coords.lat}, ${coords.lng}`;
}
