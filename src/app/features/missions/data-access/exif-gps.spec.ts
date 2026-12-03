import { MissionTarget } from '../../../models/missions.models';
import {
  extractImageExifMetadata,
  matchNearestMissionTower,
  parseImageExifMetadata,
  parseJpegExifMetadata,
  parseXmpMetadata,
} from './exif-gps';

interface MockExifSpec {
  readonly littleEndian: boolean;
  readonly latRef: string;
  readonly latDms: readonly [number, number, number];
  readonly lngRef: string;
  readonly lngDms: readonly [number, number, number];
  readonly dateTimeOriginal: string;
}

function buildMockJpegWithExif(spec: MockExifSpec): ArrayBuffer {
  const bytes = new Uint8Array(512);
  const view = new DataView(bytes.buffer);
  const le = spec.littleEndian;

  // JPEG SOI + APP1 marker
  view.setUint16(0, 0xffd8, false);
  view.setUint16(2, 0xffe1, false);
  const app1LengthPos = 4;
  // "Exif\0\0"
  bytes.set([0x45, 0x78, 0x69, 0x66, 0x00, 0x00], 6);

  const tiffStart = 12;
  // Byte order + TIFF magic 42 + IFD0 offset (8)
  view.setUint16(tiffStart, le ? 0x4949 : 0x4d4d, false);
  view.setUint16(tiffStart + 2, 42, le);
  view.setUint32(tiffStart + 4, 8, le);

  const writeIfdEntry = (
    offset: number,
    tag: number,
    type: number,
    count: number,
    valueOrOffset: number,
  ) => {
    view.setUint16(offset, tag, le);
    view.setUint16(offset + 2, type, le);
    view.setUint32(offset + 4, count, le);
    view.setUint32(offset + 8, valueOrOffset, le);
  };

  // IFD0 at tiffStart + 8 (2 entries: ExifIFD + GPSInfo)
  const ifd0Offset = tiffStart + 8;
  view.setUint16(ifd0Offset, 2, le);
  const exifIfdRel = 8 + 2 + 2 * 12 + 4;
  const gpsIfdRel = exifIfdRel + 2 + 12 + 4;

  writeIfdEntry(ifd0Offset + 2, 0x8769, 4, 1, exifIfdRel);
  writeIfdEntry(ifd0Offset + 14, 0x8825, 4, 1, gpsIfdRel);

  // ExifIFD: 1 entry (0x9003 DateTimeOriginal, 20 bytes ASCII)
  const exifIfdOffset = tiffStart + exifIfdRel;
  view.setUint16(exifIfdOffset, 1, le);
  const dataRelStart = gpsIfdRel + 2 + 4 * 12 + 4;
  const dateRel = dataRelStart;
  writeIfdEntry(exifIfdOffset + 2, 0x9003, 2, 20, dateRel);

  for (let i = 0; i < spec.dateTimeOriginal.length; i++) {
    bytes[tiffStart + dateRel + i] = spec.dateTimeOriginal.charCodeAt(i);
  }
  bytes[tiffStart + dateRel + 19] = 0;

  // GPS IFD: 4 entries (LatRef, Lat, LngRef, Lng)
  const gpsIfdOffset = tiffStart + gpsIfdRel;
  view.setUint16(gpsIfdOffset, 4, le);
  const latRel = dateRel + 24;
  const lngRel = latRel + 24;

  writeIfdEntry(gpsIfdOffset + 2, 0x0001, 2, 2, 0);
  bytes[gpsIfdOffset + 2 + 8] = spec.latRef.charCodeAt(0);
  bytes[gpsIfdOffset + 2 + 9] = 0;

  writeIfdEntry(gpsIfdOffset + 14, 0x0002, 5, 3, latRel);

  writeIfdEntry(gpsIfdOffset + 26, 0x0003, 2, 2, 0);
  bytes[gpsIfdOffset + 26 + 8] = spec.lngRef.charCodeAt(0);
  bytes[gpsIfdOffset + 26 + 9] = 0;

  writeIfdEntry(gpsIfdOffset + 38, 0x0004, 5, 3, lngRel);

  const writeDmsRationals = (relOffset: number, dms: readonly [number, number, number]) => {
    dms.forEach((part, idx) => {
      const pos = tiffStart + relOffset + idx * 8;
      view.setUint32(pos, Math.round(part * 1000), le);
      view.setUint32(pos + 4, 1000, le);
    });
  };
  writeDmsRationals(latRel, spec.latDms);
  writeDmsRationals(lngRel, spec.lngDms);

  const endPos = tiffStart + lngRel + 24;
  // EOI marker
  view.setUint16(endPos, 0xffd9, false);
  view.setUint16(app1LengthPos, endPos - 4, false);

  return bytes.slice(0, endPos + 2).buffer;
}

const makeTarget = (towerId: string, towerCode: string, latitude: number, longitude: number): MissionTarget => ({
  id: `target-${towerId}`,
  towerId,
  towerCode,
  sequence: 1,
  inspectionStatus: 'Pending',
  latitude,
  longitude,
});

describe('exif-gps', () => {
  it('extracts GPS coordinates and DateTimeOriginal from a Little-Endian JPEG EXIF buffer', async () => {
    const buffer = buildMockJpegWithExif({
      littleEndian: true,
      latRef: 'N',
      latDms: [10, 46, 36.84],
      lngRef: 'E',
      lngDms: [106, 42, 3.24],
      dateTimeOriginal: '2026:06:15 10:30:45',
    });

    const file = new File([buffer], 'uav-le.jpg', { type: 'image/jpeg' });
    const meta = await extractImageExifMetadata(file);

    expect(meta.latitude).toBeCloseTo(10.7769, 4);
    expect(meta.longitude).toBeCloseTo(106.7009, 4);
    expect(meta.capturedAt).toBe('2026-06-15T10:30:45.000Z');
  });

  it('extracts negative S/W GPS coordinates from a Big-Endian JPEG EXIF buffer', () => {
    const buffer = buildMockJpegWithExif({
      littleEndian: false,
      latRef: 'S',
      latDms: [33, 51, 54],
      lngRef: 'W',
      lngDms: [151, 12, 36],
      dateTimeOriginal: '2026:11:02 04:05:06',
    });

    const meta = parseJpegExifMetadata(buffer);
    expect(meta.latitude).toBeCloseTo(-33.865, 4);
    expect(meta.longitude).toBeCloseTo(-151.21, 4);
    expect(meta.capturedAt).toBe('2026-11-02T04:05:06.000Z');
  });

  it('returns null fields for non-JPEG files or JPEGs without EXIF', async () => {
    const plainBytes = new Uint8Array([0xff, 0xd8, 0xff, 0xd9]);
    expect(parseJpegExifMetadata(plainBytes.buffer)).toEqual({
      latitude: null,
      longitude: null,
      capturedAt: null,
    });

    const pngFile = new File([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], 'plain.png', { type: 'image/png' });
    await expect(extractImageExifMetadata(pngFile)).resolves.toEqual({
      latitude: null,
      longitude: null,
      capturedAt: null,
    });
  });

  it('always auto-assigns nearest mission tower (setting farWarning when > 150m) and breaks ties by sequence', () => {
    const targets: MissionTarget[] = [
      { ...makeTarget('t-near', 'COT-01', 10.7769, 106.7009), sequence: 2 },
      { ...makeTarget('t-far', 'COT-02', 10.785, 106.71), sequence: 1 },
    ];

    // ~55m north of COT-01
    const withinRange = matchNearestMissionTower(10.7774, 106.7009, targets, 150);
    expect(withinRange.nearestTower?.towerId).toBe('t-near');
    expect(withinRange.autoAssigned).toBe(true);
    expect(withinRange.farWarning).toBe(false);
    expect(withinRange.distanceMeters!).toBeLessThanOrEqual(150);

    // ~333m north of COT-01 -> vẫn tự gán COT-01 và gắn cờ farWarning
    const outOfRange = matchNearestMissionTower(10.7799, 106.7009, targets, 150);
    expect(outOfRange.nearestTower?.towerId).toBe('t-near');
    expect(outOfRange.autoAssigned).toBe(true);
    expect(outOfRange.farWarning).toBe(true);
    expect(outOfRange.distanceMeters!).toBeGreaterThan(150);

    // Khoảng cách bằng nhau -> chọn cột có sequence nhỏ hơn
    const tiedTargets: MissionTarget[] = [
      { ...makeTarget('t-seq-2', 'COT-2', 10.7769, 106.7009), sequence: 2 },
      { ...makeTarget('t-seq-1', 'COT-1', 10.7769, 106.7009), sequence: 1 },
    ];
    const tied = matchNearestMissionTower(10.7769, 106.7009, tiedTargets, 150);
    expect(tied.nearestTower?.towerId).toBe('t-seq-1');
  });

  it('extracts GPS from DJI XMP (GpsLongtitude), JPEG APP1 XMP, raw TIFF, PNG eXIf, and WebP EXIF', async () => {
    const xmpXml = `<x:xmpmeta><rdf:RDF><rdf:Description drone-dji:GpsLatitude="+10.81234" drone-dji:GpsLongtitude="+106.70456" xmp:CreateDate="2026-12-01T08:15:00Z"/></rdf:RDF></x:xmpmeta>`;
    expect(parseXmpMetadata(xmpXml)).toEqual({
      latitude: 10.81234,
      longitude: 106.70456,
      capturedAt: '2026-12-01T08:15:00.000Z',
    });

    // JPEG APP1 XMP fallback
    const xmpPayload = new TextEncoder().encode(`http://ns.adobe.com/xap/1.0/\0${xmpXml}`);
    const jpegWithXmp = new Uint8Array(6 + xmpPayload.length);
    const jpegView = new DataView(jpegWithXmp.buffer);
    jpegView.setUint16(0, 0xffd8, false);
    jpegView.setUint16(2, 0xffe1, false);
    jpegView.setUint16(4, xmpPayload.length + 2, false);
    jpegWithXmp.set(xmpPayload, 6);
    const jpegMeta = await extractImageExifMetadata(new File([jpegWithXmp], 'dji.jpg', { type: 'image/jpeg' }));
    expect(jpegMeta.latitude).toBeCloseTo(10.81234, 5);
    expect(jpegMeta.longitude).toBeCloseTo(106.70456, 5);

    // Tạo khối TIFF chuẩn từ buildMockJpegWithExif (nằm bắt đầu ở offset 12 và kết thúc trước 2 byte EOI)
    const mockJpeg = buildMockJpegWithExif({
      littleEndian: true,
      latRef: 'N',
      latDms: [10, 46, 36.84],
      lngRef: 'E',
      lngDms: [106, 42, 3.24],
      dateTimeOriginal: '2026:06:15 10:30:45',
    });
    const tiffBytes = new Uint8Array(mockJpeg.slice(12, mockJpeg.byteLength - 2));

    // Raw TIFF
    const rawTiffMeta = parseImageExifMetadata(tiffBytes.buffer);
    expect(rawTiffMeta.latitude).toBeCloseTo(10.7769, 4);
    expect(rawTiffMeta.longitude).toBeCloseTo(106.7009, 4);

    // PNG với chunk eXIf
    const pngBytes = new Uint8Array(8 + 12 + tiffBytes.length + 12);
    pngBytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
    const pngView = new DataView(pngBytes.buffer);
    pngView.setUint32(8, tiffBytes.length, false);
    pngBytes.set([0x65, 0x58, 0x49, 0x66], 12); // eXIf
    pngBytes.set(tiffBytes, 16);
    const iendPos = 16 + tiffBytes.length + 4;
    pngView.setUint32(iendPos, 0, false);
    pngBytes.set([0x49, 0x45, 0x4e, 0x44], iendPos + 4); // IEND
    const pngMeta = await extractImageExifMetadata(new File([pngBytes], 'uav.png', { type: 'image/png' }));
    expect(pngMeta.latitude).toBeCloseTo(10.7769, 4);
    expect(pngMeta.longitude).toBeCloseTo(106.7009, 4);

    // WebP với chunk EXIF
    const pad = tiffBytes.length % 2;
    const webpBytes = new Uint8Array(12 + 8 + tiffBytes.length + pad);
    webpBytes.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
    webpBytes.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
    webpBytes.set([0x45, 0x58, 0x49, 0x46], 12); // EXIF
    new DataView(webpBytes.buffer).setUint32(16, tiffBytes.length, true);
    webpBytes.set(tiffBytes, 20);
    const webpMeta = await extractImageExifMetadata(new File([webpBytes], 'uav.webp', { type: 'image/webp' }));
    expect(webpMeta.latitude).toBeCloseTo(10.7769, 4);
    expect(webpMeta.longitude).toBeCloseTo(106.7009, 4);
  });
});
