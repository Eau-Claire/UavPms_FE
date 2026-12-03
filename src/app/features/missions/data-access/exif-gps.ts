import { MissionTarget } from '../../../models/missions.models';
import { haversineDistanceMeters } from './mission-access';

const JPEG_SOI_MARKER = 0xffd8;
const TIFF_MAGIC_NUMBER = 42;
const TIFF_ENDIAN_LE = 0x4949;
const TIFF_ENDIAN_BE = 0x4d4d;

const TAG_DATE_TIME = 0x0132;
const TAG_EXIF_IFD_POINTER = 0x8769;
const TAG_GPS_IFD_POINTER = 0x8825;
const TAG_DATE_TIME_ORIGINAL = 0x9003;

const TAG_GPS_LATITUDE_REF = 0x0001;
const TAG_GPS_LATITUDE = 0x0002;
const TAG_GPS_LONGITUDE_REF = 0x0003;
const TAG_GPS_LONGITUDE = 0x0004;

const TIFF_TYPE_ASCII = 2;
const TIFF_TYPE_RATIONAL = 5;
const TIFF_TYPE_SRATIONAL = 10;
const TIFF_TYPE_FLOAT = 11;
const TIFF_TYPE_DOUBLE = 12;

const MAX_EXIF_READ_BYTES = 4 * 1024 * 1024;
const DISTANCE_TIE_EPSILON_METERS = 1e-6;
const XMP_APP1_HEADER = 'http://ns.adobe.com/xap/1.0/\0';
const EXIF_APP1_HEADER = 'Exif\0\0';
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export const DEFAULT_EXIF_MATCH_RADIUS_METERS = 150;

export interface ImageExifMetadata {
  readonly latitude: number | null;
  readonly longitude: number | null;
  readonly capturedAt: string | null;
}

export interface NearestTowerMatch {
  readonly nearestTower: MissionTarget | null;
  readonly distanceMeters: number | null;
  readonly autoAssigned: boolean;
  readonly farWarning: boolean;
}

interface IfdEntry {
  readonly tag: number;
  readonly type: number;
  readonly count: number;
  readonly valueOffset: number;
  readonly inlineOffset: number;
}

const EMPTY_EXIF: ImageExifMetadata = { latitude: null, longitude: null, capturedAt: null };

/** Đọc GPS metadata (EXIF/XMP) và thời gian chụp từ JPEG, PNG, WebP hoặc TIFF (không throw nếu thiếu). */
export async function extractImageExifMetadata(file: File): Promise<ImageExifMetadata> {
  try {
    const slice = file.size > MAX_EXIF_READ_BYTES && typeof file.slice === 'function'
      ? file.slice(0, MAX_EXIF_READ_BYTES)
      : file;
    const buffer = await slice.arrayBuffer();
    return parseImageExifMetadata(buffer);
  } catch {
    return EMPTY_EXIF;
  }
}

/** Alias giữ tương thích cho các module đang import tên hàm cũ. */
export function parseJpegExifMetadata(buffer: ArrayBuffer): ImageExifMetadata {
  return parseImageExifMetadata(buffer);
}

/** Phân tích metadata GPS và thời gian chụp theo chữ ký nhị phân (JPEG EXIF/XMP, TIFF, PNG, WebP). */
export function parseImageExifMetadata(buffer: ArrayBuffer): ImageExifMetadata {
  try {
    const bytes = new Uint8Array(buffer);
    const view = new DataView(buffer);

    if (view.byteLength >= 4 && view.getUint16(0, false) === JPEG_SOI_MARKER) {
      return parseJpegContainer(view, bytes);
    }
    if (isTiffHeaderAt(view, 0)) {
      return parseTiffExifAt(view, 0);
    }
    if (isPngSignature(bytes)) {
      return parsePngContainer(view, bytes);
    }
    if (isWebpSignature(bytes)) {
      return parseWebpContainer(view, bytes);
    }
    return EMPTY_EXIF;
  } catch {
    return EMPTY_EXIF;
  }
}

/** Đọc GPS và thời gian từ chuỗi XML XMP (hỗ trợ cả chuẩn DJI drone-dji và exif:GPSLatitude). */
export function parseXmpMetadata(xmpText: string): ImageExifMetadata {
  if (!xmpText) return EMPTY_EXIF;

  const rawLat = readXmpTagValue(xmpText, [
    'drone-dji:GpsLatitude',
    'dji:GpsLatitude',
    'exif:GPSLatitude',
  ]);
  const rawLng = readXmpTagValue(xmpText, [
    'drone-dji:GpsLongtitude',
    'drone-dji:GpsLongitude',
    'dji:GpsLongtitude',
    'dji:GpsLongitude',
    'exif:GPSLongitude',
  ]);

  const latitude = rawLat ? parseXmpCoordinate(rawLat, true) : null;
  const longitude = rawLng ? parseXmpCoordinate(rawLng, false) : null;
  const coordsUsable = isUsableGpsCoordinate(latitude, longitude);

  const rawDate = readXmpTagValue(xmpText, [
    'exif:DateTimeOriginal',
    'xmp:CreateDate',
    'photoshop:DateCreated',
  ]);
  const capturedAt = rawDate ? parseXmpDateIso(rawDate) : null;

  return {
    latitude: coordsUsable ? latitude : null,
    longitude: coordsUsable ? longitude : null,
    capturedAt,
  };
}

/** Luôn chọn cột gần nhất có tọa độ thuộc nhiệm vụ theo [BRL-08] (hòa chọn sequence nhỏ hơn, cảnh báo khi > maxDistanceMeters). */
export function matchNearestMissionTower(
  lat: number | null,
  lng: number | null,
  targets: readonly MissionTarget[],
  maxDistanceMeters = DEFAULT_EXIF_MATCH_RADIUS_METERS,
): NearestTowerMatch {
  if (typeof lat !== 'number' || typeof lng !== 'number' || !isUsableGpsCoordinate(lat, lng)) {
    return { nearestTower: null, distanceMeters: null, autoAssigned: false, farWarning: false };
  }

  let nearestTower: MissionTarget | null = null;
  let minDistance = Number.POSITIVE_INFINITY;

  for (const target of targets) {
    if (!isUsableGpsCoordinate(target.latitude ?? null, target.longitude ?? null)) continue;
    const distance = haversineDistanceMeters(lat, lng, target.latitude as number, target.longitude as number);
    const isCloser = distance < minDistance - DISTANCE_TIE_EPSILON_METERS;
    const isTieWithSmallerSeq =
      Math.abs(distance - minDistance) <= DISTANCE_TIE_EPSILON_METERS &&
      (target.sequence ?? Number.MAX_SAFE_INTEGER) < (nearestTower?.sequence ?? Number.MAX_SAFE_INTEGER);

    if (isCloser || isTieWithSmallerSeq) {
      minDistance = distance;
      nearestTower = target;
    }
  }

  if (!nearestTower || !Number.isFinite(minDistance)) {
    return { nearestTower: null, distanceMeters: null, autoAssigned: false, farWarning: false };
  }

  return {
    nearestTower,
    distanceMeters: minDistance,
    autoAssigned: true,
    farWarning: minDistance > maxDistanceMeters,
  };
}

function parseJpegContainer(view: DataView, bytes: Uint8Array): ImageExifMetadata {
  let exifMeta: ImageExifMetadata = EMPTY_EXIF;
  let xmpMeta: ImageExifMetadata = EMPTY_EXIF;

  let pos = 2;
  while (pos + 2 <= view.byteLength) {
    if (view.getUint8(pos) !== 0xff) break;
    while (pos < view.byteLength && view.getUint8(pos) === 0xff) {
      pos++;
    }
    if (pos >= view.byteLength) break;

    const marker = view.getUint8(pos);
    pos++;

    if (marker === 0xd9 || marker === 0xda) break;
    if (marker === 0x00 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) continue;
    if (pos + 2 > view.byteLength) break;

    const segmentLength = view.getUint16(pos, false);
    if (segmentLength < 2 || pos + segmentLength > view.byteLength) break;

    if (marker === 0xe1) {
      const payloadStart = pos + 2;
      const payloadLength = segmentLength - 2;
      if (payloadLength >= EXIF_APP1_HEADER.length && matchesAsciiPrefix(bytes, payloadStart, EXIF_APP1_HEADER)) {
        exifMeta = mergeExifMetadata(exifMeta, parseTiffExifAt(view, payloadStart + EXIF_APP1_HEADER.length));
      } else if (payloadLength >= XMP_APP1_HEADER.length && matchesAsciiPrefix(bytes, payloadStart, XMP_APP1_HEADER)) {
        const xml = decodeUtf8(bytes.subarray(payloadStart + XMP_APP1_HEADER.length, payloadStart + payloadLength));
        xmpMeta = mergeExifMetadata(xmpMeta, parseXmpMetadata(xml));
      }
    }

    pos += segmentLength;
  }

  return mergeExifMetadata(exifMeta, xmpMeta);
}

function parsePngContainer(view: DataView, bytes: Uint8Array): ImageExifMetadata {
  let exifMeta: ImageExifMetadata = EMPTY_EXIF;
  let xmpMeta: ImageExifMetadata = EMPTY_EXIF;

  let pos = 8;
  while (pos + 12 <= view.byteLength) {
    const length = view.getUint32(pos, false);
    const type = readAsciiFixed(bytes, pos + 4, 4);
    const dataStart = pos + 8;
    const dataEnd = dataStart + length;
    if (dataEnd + 4 > view.byteLength) break;

    if (type === 'eXIf') {
      const tiffStart = matchesAsciiPrefix(bytes, dataStart, EXIF_APP1_HEADER)
        ? dataStart + EXIF_APP1_HEADER.length
        : dataStart;
      exifMeta = mergeExifMetadata(exifMeta, parseTiffExifAt(view, tiffStart));
    } else if (type === 'iTXt' || type === 'tEXt') {
      const text = decodeUtf8(bytes.subarray(dataStart, dataEnd));
      if (text.toLowerCase().includes('gpslatitude') || text.includes('<x:xmpmeta')) {
        xmpMeta = mergeExifMetadata(xmpMeta, parseXmpMetadata(text));
      }
    }

    if (type === 'IEND') break;
    pos = dataEnd + 4;
  }

  return mergeExifMetadata(exifMeta, xmpMeta);
}

function parseWebpContainer(view: DataView, bytes: Uint8Array): ImageExifMetadata {
  let exifMeta: ImageExifMetadata = EMPTY_EXIF;
  let xmpMeta: ImageExifMetadata = EMPTY_EXIF;

  let pos = 12;
  while (pos + 8 <= view.byteLength) {
    const chunkId = readAsciiFixed(bytes, pos, 4);
    const chunkSize = view.getUint32(pos + 4, true);
    const dataStart = pos + 8;
    const dataEnd = dataStart + chunkSize;
    if (dataEnd > view.byteLength) break;

    if (chunkId === 'EXIF') {
      const tiffStart = matchesAsciiPrefix(bytes, dataStart, EXIF_APP1_HEADER)
        ? dataStart + EXIF_APP1_HEADER.length
        : dataStart;
      exifMeta = mergeExifMetadata(exifMeta, parseTiffExifAt(view, tiffStart));
    } else if (chunkId === 'XMP ') {
      const xml = decodeUtf8(bytes.subarray(dataStart, dataEnd));
      xmpMeta = mergeExifMetadata(xmpMeta, parseXmpMetadata(xml));
    }

    pos = dataEnd + (chunkSize % 2);
  }

  return mergeExifMetadata(exifMeta, xmpMeta);
}

function parseTiffExifAt(view: DataView, tiffStart: number): ImageExifMetadata {
  if (!isTiffHeaderAt(view, tiffStart)) return EMPTY_EXIF;

  const endianMarker = view.getUint16(tiffStart, false);
  const littleEndian = endianMarker === TIFF_ENDIAN_LE;
  const ifd0Offset = tiffStart + view.getUint32(tiffStart + 4, littleEndian);
  const ifd0 = readIfdEntries(view, ifd0Offset, tiffStart, littleEndian);

  let latitude: number | null = null;
  let longitude: number | null = null;
  const gpsPointer = ifd0.get(TAG_GPS_IFD_POINTER);
  if (gpsPointer) {
    const gpsIfd = readIfdEntries(view, tiffStart + gpsPointer.valueOffset, tiffStart, littleEndian);
    const coords = extractGpsCoordinates(view, gpsIfd, tiffStart, littleEndian);
    latitude = coords.latitude;
    longitude = coords.longitude;
  }

  let capturedAt: string | null = null;
  const exifPointer = ifd0.get(TAG_EXIF_IFD_POINTER);
  if (exifPointer) {
    const exifIfd = readIfdEntries(view, tiffStart + exifPointer.valueOffset, tiffStart, littleEndian);
    const dateEntry = exifIfd.get(TAG_DATE_TIME_ORIGINAL);
    if (dateEntry) {
      capturedAt = parseExifDateTimeIso(readAsciiValue(view, dateEntry, tiffStart));
    }
  }
  if (!capturedAt) {
    const ifd0Date = ifd0.get(TAG_DATE_TIME);
    if (ifd0Date) {
      capturedAt = parseExifDateTimeIso(readAsciiValue(view, ifd0Date, tiffStart));
    }
  }

  return { latitude, longitude, capturedAt };
}

function mergeExifMetadata(primary: ImageExifMetadata, fallback: ImageExifMetadata): ImageExifMetadata {
  const primaryHasCoords = isUsableGpsCoordinate(primary.latitude, primary.longitude);
  const fallbackHasCoords = isUsableGpsCoordinate(fallback.latitude, fallback.longitude);
  return {
    latitude: primaryHasCoords ? primary.latitude : fallbackHasCoords ? fallback.latitude : null,
    longitude: primaryHasCoords ? primary.longitude : fallbackHasCoords ? fallback.longitude : null,
    capturedAt: primary.capturedAt ?? fallback.capturedAt ?? null,
  };
}

function isTiffHeaderAt(view: DataView, offset: number): boolean {
  if (offset < 0 || offset + 8 > view.byteLength) return false;
  const endianMarker = view.getUint16(offset, false);
  if (endianMarker !== TIFF_ENDIAN_LE && endianMarker !== TIFF_ENDIAN_BE) return false;
  return view.getUint16(offset + 2, endianMarker === TIFF_ENDIAN_LE) === TIFF_MAGIC_NUMBER;
}

function isPngSignature(bytes: Uint8Array): boolean {
  if (bytes.byteLength < PNG_SIGNATURE.length) return false;
  return PNG_SIGNATURE.every((byte, idx) => bytes[idx] === byte);
}

function isWebpSignature(bytes: Uint8Array): boolean {
  return bytes.byteLength >= 12 && readAsciiFixed(bytes, 0, 4) === 'RIFF' && readAsciiFixed(bytes, 8, 4) === 'WEBP';
}

function matchesAsciiPrefix(bytes: Uint8Array, offset: number, text: string): boolean {
  if (offset < 0 || offset + text.length > bytes.byteLength) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function readAsciiFixed(bytes: Uint8Array, offset: number, length: number): string {
  if (offset < 0 || offset + length > bytes.byteLength) return '';
  let result = '';
  for (let i = 0; i < length; i++) {
    result += String.fromCharCode(bytes[offset + i]);
  }
  return result;
}

function decodeUtf8(bytes: Uint8Array): string {
  try {
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
  } catch {
    let result = '';
    for (let i = 0; i < bytes.byteLength; i++) {
      result += String.fromCharCode(bytes[i]);
    }
    return result;
  }
}

function readXmpTagValue(xml: string, tagNames: readonly string[]): string | null {
  for (const tag of tagNames) {
    const escaped = tag.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const attrMatch = xml.match(new RegExp(`\\b${escaped}\\s*=\\s*["']([^"']+)["']`, 'i'));
    if (attrMatch?.[1]?.trim()) return attrMatch[1].trim();

    const elemMatch = xml.match(new RegExp(`<${escaped}(?:\\s[^>]*)?>\\s*([^<]+?)\\s*</${escaped}>`, 'i'));
    if (elemMatch?.[1]?.trim()) return elemMatch[1].trim();
  }
  return null;
}

function parseXmpCoordinate(raw: string, isLatitude: boolean): number | null {
  const cleaned = raw.trim();
  const limit = isLatitude ? 90 : 180;
  const decimalMatch = cleaned.match(/^([+-]?\d+(?:\.\d+)?)\s*([NSEW])?$/i);
  if (decimalMatch) {
    let value = Number(decimalMatch[1]);
    const ref = decimalMatch[2]?.toUpperCase();
    if (!Number.isFinite(value)) return null;
    if (ref === 'S' || ref === 'W') value = -Math.abs(value);
    return Math.abs(value) <= limit ? value : null;
  }

  // Hỗ trợ dạng XMP EXIF DMS: "10,48.072N" hoặc "10,48,4.32N"
  const dmsParts = cleaned.match(
    /^(\d+(?:\.\d+)?)[,\s°]+(\d+(?:\.\d+)?)(?:[,\s']+(\d+(?:\.\d+)?)\s*"?)?\s*([NSEW])$/i,
  );
  if (!dmsParts) return null;

  const deg = Number(dmsParts[1]);
  const min = Number(dmsParts[2]);
  const sec = dmsParts[3] ? Number(dmsParts[3]) : 0;
  const ref = dmsParts[4].toUpperCase();
  const decimal = deg + min / 60 + sec / 3600;
  if (!Number.isFinite(decimal) || decimal > limit) return null;
  return ref === 'S' || ref === 'W' ? -Math.abs(decimal) : decimal;
}

function parseXmpDateIso(raw: string): string | null {
  const exifIso = parseExifDateTimeIso(raw);
  if (exifIso) return exifIso;
  const timestamp = Date.parse(raw.trim());
  return Number.isFinite(timestamp) ? new Date(timestamp).toISOString() : null;
}

function isUsableGpsCoordinate(lat: number | null, lng: number | null): lat is number {
  if (typeof lat !== 'number' || typeof lng !== 'number') return false;
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  if (lat < -90 || lat > 90 || lng < -180 || lng > 180) return false;
  return !(lat === 0 && lng === 0);
}

function readIfdEntries(
  view: DataView,
  ifdOffset: number,
  tiffStart: number,
  littleEndian: boolean,
): Map<number, IfdEntry> {
  const entries = new Map<number, IfdEntry>();
  if (ifdOffset < tiffStart || ifdOffset + 2 > view.byteLength) return entries;

  const count = view.getUint16(ifdOffset, littleEndian);
  for (let i = 0; i < count; i++) {
    const entryOffset = ifdOffset + 2 + i * 12;
    if (entryOffset + 12 > view.byteLength) break;

    const tag = view.getUint16(entryOffset, littleEndian);
    const type = view.getUint16(entryOffset + 2, littleEndian);
    const valueCount = view.getUint32(entryOffset + 4, littleEndian);
    const valueOffset = view.getUint32(entryOffset + 8, littleEndian);
    entries.set(tag, { tag, type, count: valueCount, valueOffset, inlineOffset: entryOffset + 8 });
  }
  return entries;
}

function extractGpsCoordinates(
  view: DataView,
  gpsIfd: ReadonlyMap<number, IfdEntry>,
  tiffStart: number,
  littleEndian: boolean,
): { readonly latitude: number | null; readonly longitude: number | null } {
  const latEntry = gpsIfd.get(TAG_GPS_LATITUDE);
  const lngEntry = gpsIfd.get(TAG_GPS_LONGITUDE);
  if (!latEntry || !lngEntry) return { latitude: null, longitude: null };

  const latRefEntry = gpsIfd.get(TAG_GPS_LATITUDE_REF);
  const lngRefEntry = gpsIfd.get(TAG_GPS_LONGITUDE_REF);
  const latRef = latRefEntry ? readAsciiValue(view, latRefEntry, tiffStart).toUpperCase() : 'N';
  const lngRef = lngRefEntry ? readAsciiValue(view, lngRefEntry, tiffStart).toUpperCase() : 'E';

  const latDms = readDmsValues(view, latEntry, tiffStart, littleEndian);
  const lngDms = readDmsValues(view, lngEntry, tiffStart, littleEndian);
  const latitude = dmsToDecimal(latDms, latRef, 'S');
  const longitude = dmsToDecimal(lngDms, lngRef, 'W');

  if (!isUsableGpsCoordinate(latitude, longitude)) {
    return { latitude: null, longitude: null };
  }
  return { latitude, longitude };
}

function readDmsValues(
  view: DataView,
  entry: IfdEntry,
  tiffStart: number,
  littleEndian: boolean,
): readonly [number, number, number] | null {
  if (entry.count < 3) return null;
  const dataOffset = tiffStart + entry.valueOffset;

  if (entry.type === TIFF_TYPE_FLOAT) {
    if (dataOffset < tiffStart || dataOffset + 12 > view.byteLength) return null;
    return [
      view.getFloat32(dataOffset, littleEndian),
      view.getFloat32(dataOffset + 4, littleEndian),
      view.getFloat32(dataOffset + 8, littleEndian),
    ];
  }

  if (entry.type === TIFF_TYPE_DOUBLE) {
    if (dataOffset < tiffStart || dataOffset + 24 > view.byteLength) return null;
    return [
      view.getFloat64(dataOffset, littleEndian),
      view.getFloat64(dataOffset + 8, littleEndian),
      view.getFloat64(dataOffset + 16, littleEndian),
    ];
  }

  if (entry.type !== TIFF_TYPE_RATIONAL && entry.type !== TIFF_TYPE_SRATIONAL) return null;
  if (dataOffset < tiffStart || dataOffset + 24 > view.byteLength) return null;

  const signed = entry.type === TIFF_TYPE_SRATIONAL;
  const values: number[] = [];
  for (let i = 0; i < 3; i++) {
    const pos = dataOffset + i * 8;
    const num = signed ? view.getInt32(pos, littleEndian) : view.getUint32(pos, littleEndian);
    const den = signed ? view.getInt32(pos + 4, littleEndian) : view.getUint32(pos + 4, littleEndian);
    if (den === 0) {
      if (i === 2 && num === 0) {
        values.push(0);
        continue;
      }
      return null;
    }
    values.push(num / den);
  }
  return [values[0], values[1], values[2]];
}

function dmsToDecimal(
  dms: readonly [number, number, number] | null,
  ref: string,
  negativeRef: string,
): number | null {
  if (!dms) return null;
  const decimal = dms[0] + dms[1] / 60 + dms[2] / 3600;
  if (!Number.isFinite(decimal)) return null;
  return ref.startsWith(negativeRef) ? -Math.abs(decimal) : decimal;
}

function readAsciiValue(view: DataView, entry: IfdEntry, tiffStart: number): string {
  if (entry.type !== TIFF_TYPE_ASCII || entry.count === 0) return '';
  const start = entry.count <= 4 ? entry.inlineOffset : tiffStart + entry.valueOffset;
  if (start < 0 || start + entry.count > view.byteLength) return '';

  let result = '';
  for (let i = 0; i < entry.count; i++) {
    const byte = view.getUint8(start + i);
    if (byte === 0) break;
    result += String.fromCharCode(byte);
  }
  return result.trim();
}

function parseExifDateTimeIso(raw: string): string | null {
  const match = raw.trim().match(/^(\d{4}):(\d{2}):(\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hour = Number(match[4]);
  const minute = Number(match[5]);
  const second = Number(match[6]);

  if (month < 1 || month > 12 || day < 1 || day > 31 || hour > 23 || minute > 59 || second > 59) {
    return null;
  }

  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second));
  if (
    Number.isNaN(date.getTime()) ||
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return date.toISOString();
}
