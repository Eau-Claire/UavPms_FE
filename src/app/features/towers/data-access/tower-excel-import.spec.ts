import { TransmissionLineSummary } from '../../../models/lines.models';
import {
  buildCleanImportFile,
  buildTowerSampleXlsx,
  parseCsvRows,
  parseTowerImportFile,
  parseXlsxRows,
  RawTowerImportRow,
  TOWER_IMPORT_HEADER,
  towerImportKey,
  validateTowerImportRows,
} from './tower-excel-import';

const line = (id: string, lineCode: string, name: string): TransmissionLineSummary => ({
  id,
  regionId: 'r1',
  regionName: 'Khu vực thử nghiệm',
  lineCode,
  name,
  voltageKv: 110,
  description: null,
  isActive: true,
  towerCount: 0,
  activeSpanCount: 0,
  createdAt: '2026-12-01T00:00:00Z',
  updatedAt: null,
});

const lines: readonly TransmissionLineSummary[] = [
  line('l1', 'L110-A', 'Tuyến 110kV A'),
  line('l2', 'L110-B', 'Tuyến 110kV B'),
];

const HEADER = 'TransmissionLineCode,TowerCode,Latitude,Longitude,TowerType,Address,SequenceOrder';

const raw = (rowNumber: number, overrides: Partial<RawTowerImportRow>): RawTowerImportRow => ({
  rowNumber,
  rawLineCode: 'L110-A',
  towerCode: `COT-${rowNumber}`,
  rawLatitude: '10.77',
  rawLongitude: '106.70',
  towerType: '',
  address: '',
  rawSequenceOrder: '',
  ...overrides,
});

describe('tower-excel-import (FE-REQ-201, BE-REQ-201 FR-003)', () => {
  it('FR-003: uses the 7-column V3 header without RegionId', () => {
    expect(TOWER_IMPORT_HEADER.join(',')).toBe(HEADER);
    expect(TOWER_IMPORT_HEADER).not.toContain('RegionId' as never);
  });

  it('parses CSV with comma or semicolon delimiters, UTF-8 BOM, and quoted commas', () => {
    const commaCsv = `\uFEFF${HEADER}\nL110-A,T-01,10.77,106.70,Thép,"Số 1, Đường Lê Lợi",1\n\n`;
    expect(parseCsvRows(commaCsv)).toEqual([
      HEADER.split(','),
      ['L110-A', 'T-01', '10.77', '106.70', 'Thép', 'Số 1, Đường Lê Lợi', '1'],
    ]);

    const semiCsv = `${HEADER.replace(/,/g, ';')}\nL110-B;T-02;"10,80";"106,73";Bê tông;Số 2;`;
    expect(parseCsvRows(semiCsv)).toEqual([
      HEADER.split(','),
      ['L110-B', 'T-02', '10,80', '106,73', 'Bê tông', 'Số 2', ''],
    ]);
  });

  it('builds a sample .xlsx with the V3 header and round-trips it', async () => {
    const sampleBlob = buildTowerSampleXlsx(lines);
    const sampleFile = new File([await sampleBlob.arrayBuffer()], 'mau-nhap-cot-dien.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const sheetRows = await parseXlsxRows(await sampleFile.arrayBuffer());
    expect(sheetRows[0]).toEqual(HEADER.split(','));
    expect(sheetRows[1]).toEqual([
      'L110-A',
      'COT-MAU-01',
      '21.028511',
      '105.804817',
      'Thép đơn thân',
      'Số 1 Đường mẫu',
      '1',
    ]);

    const parsed = await parseTowerImportFile(sampleFile);
    expect(parsed).toEqual([
      {
        rowNumber: 2,
        rawLineCode: 'L110-A',
        towerCode: 'COT-MAU-01',
        rawLatitude: '21.028511',
        rawLongitude: '105.804817',
        towerType: 'Thép đơn thân',
        address: 'Số 1 Đường mẫu',
        rawSequenceOrder: '1',
      },
    ]);
  });

  it('FR-003: matches the line by code (case-insensitive) and flags missing/unknown lines', () => {
    const validated = validateTowerImportRows(
      [
        raw(2, { rawLineCode: 'l110-b' }),
        raw(3, { rawLineCode: '' }),
        raw(4, { rawLineCode: 'KHONG-CO' }),
      ],
      lines,
      new Set(),
    );

    expect(validated[0].isValid).toBe(true);
    expect(validated[0].resolvedLineId).toBe('l2');
    expect(validated[0].resolvedLineCode).toBe('L110-B');
    expect(validated[1].errors).toEqual(['Thiếu mã tuyến']);
    expect(validated[2].errors).toEqual(['Không tìm thấy tuyến trong phạm vi của bạn']);
  });

  it('FR-002: tower code is unique per line, not globally', () => {
    const existing = new Set([towerImportKey('l1', 'COT-DUP')]);
    const validated = validateTowerImportRows(
      [
        raw(2, { towerCode: 'COT-DUP' }),
        raw(3, { towerCode: 'COT-DUP', rawLineCode: 'L110-B' }),
        raw(4, { towerCode: 'COT-NEW' }),
        raw(5, { towerCode: 'cot-new' }),
      ],
      lines,
      existing,
    );

    expect(validated[0].errors).toEqual(['Trùng mã cột đã có trên tuyến']);
    expect(validated[1].isValid).toBe(true);
    expect(validated[2].isValid).toBe(true);
    expect(validated[3].errors).toEqual(['Trùng mã cột trong file']);
  });

  it('validates WGS84 coordinates and the optional SequenceOrder', () => {
    const validated = validateTowerImportRows(
      [
        raw(2, { rawLatitude: '95', rawLongitude: '200' }),
        raw(3, { rawLatitude: 'abc' }),
        raw(4, { rawSequenceOrder: '0' }),
        raw(5, { rawSequenceOrder: '2.5' }),
        raw(6, { rawSequenceOrder: '7', rawLatitude: '10,775' }),
        raw(7, { rawSequenceOrder: '' }),
      ],
      lines,
      new Set(),
    );

    expect(validated[0].errors).toEqual([
      'Vĩ độ phải nằm trong [-90, 90]',
      'Kinh độ phải nằm trong [-180, 180]',
    ]);
    expect(validated[1].errors).toEqual(['Vĩ độ không hợp lệ']);
    expect(validated[2].errors).toEqual(['Thứ tự phải là số nguyên từ 1 trở lên']);
    expect(validated[3].errors).toEqual(['Thứ tự phải là số nguyên từ 1 trở lên']);
    expect(validated[4].isValid).toBe(true);
    expect(validated[4].sequenceOrder).toBe(7);
    expect(validated[4].latitude).toBeCloseTo(10.775, 5);
    expect(validated[5].isValid).toBe(true);
    expect(validated[5].sequenceOrder).toBeNull();
  });

  it('FR-003: builds a clean RFC4180 CSV with the V3 header and only valid rows', async () => {
    const validated = validateTowerImportRows(
      [
        raw(2, {
          rawLineCode: 'l110-a',
          towerCode: 'COT-OK',
          towerType: 'Thép đơn thân',
          address: 'Số 5, Đường Xuân Thủy',
          rawSequenceOrder: '3',
        }),
        raw(3, { rawLineCode: 'KHONG-CO', towerCode: 'COT-BAD' }),
        raw(4, { towerCode: 'COT-AUTO', rawLatitude: '10.8', rawLongitude: '106.7' }),
      ],
      lines,
      new Set(),
    );

    const file = buildCleanImportFile(validated);
    const content = await file.text();
    expect(content.split('\r\n')).toEqual([
      HEADER,
      'L110-A,COT-OK,10.77,106.7,Thép đơn thân,"Số 5, Đường Xuân Thủy",3',
      'L110-A,COT-AUTO,10.8,106.7,,,',
    ]);
  });
});
