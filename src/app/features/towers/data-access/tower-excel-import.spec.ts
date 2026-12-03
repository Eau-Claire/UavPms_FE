import { RegionLookup } from '../../../models/assets.models';
import {
  buildCleanImportFile,
  buildTowerSampleXlsx,
  parseCsvRows,
  parseTowerImportFile,
  parseXlsxRows,
  validateTowerImportRows,
} from './tower-excel-import';

const regions: readonly RegionLookup[] = [
  { id: '11111111-1111-1111-1111-111111111111', name: 'Phường Bến Nghé, Quận 1, TP. HCM', code: 'Q1-BN' },
  { id: '22222222-2222-2222-2222-222222222222', name: 'Phường Thảo Điền, Quận 2', code: 'Q2-TD' },
];

describe('tower-excel-import', () => {
  it('parses CSV with comma or semicolon delimiters, UTF-8 BOM, and quoted commas', () => {
    const commaCsv = '\uFEFFRegion,TowerCode,Latitude,Longitude,PoleType,Address\nQ1-BN,T-01,10.77,106.70,Thép,"Số 1, Đường Lê Lợi"\n\n';
    expect(parseCsvRows(commaCsv)).toEqual([
      ['Region', 'TowerCode', 'Latitude', 'Longitude', 'PoleType', 'Address'],
      ['Q1-BN', 'T-01', '10.77', '106.70', 'Thép', 'Số 1, Đường Lê Lợi'],
    ]);

    const semiCsv = 'Region;TowerCode;Latitude;Longitude;PoleType;Address\nQ2-TD;T-02;"10,80";"106,73";Bê tông;Số 2';
    expect(parseCsvRows(semiCsv)).toEqual([
      ['Region', 'TowerCode', 'Latitude', 'Longitude', 'PoleType', 'Address'],
      ['Q2-TD', 'T-02', '10,80', '106,73', 'Bê tông', 'Số 2'],
    ]);
  });

  it('builds a valid sample .xlsx and round-trips it through parseXlsxRows and parseTowerImportFile', async () => {
    const sampleBlob = buildTowerSampleXlsx(regions);
    const sampleFile = new File([await sampleBlob.arrayBuffer()], 'mau-nhap-cot-dien.xlsx', {
      type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });

    const sheetRows = await parseXlsxRows(await sampleFile.arrayBuffer());
    expect(sheetRows[0]).toEqual(['RegionId', 'TowerCode', 'Latitude', 'Longitude', 'PoleType', 'Address']);
    expect(sheetRows[1]).toEqual(['Q1-BN', 'COT-MAU-01', '21.028511', '105.804817', 'Thép đơn thân', 'Số 1 Đường mẫu']);

    const parsed = await parseTowerImportFile(sampleFile);
    expect(parsed).toEqual([
      {
        rowNumber: 2,
        rawRegion: 'Q1-BN',
        towerCode: 'COT-MAU-01',
        rawLatitude: '21.028511',
        rawLongitude: '105.804817',
        poleType: 'Thép đơn thân',
        address: 'Số 1 Đường mẫu',
      },
    ]);
  });

  it('matches regions by GUID, code, full name, and abbreviated name while flagging invalid rows', () => {
    const rawRows = [
      {
        rowNumber: 2,
        rawRegion: '11111111-1111-1111-1111-111111111111',
        towerCode: 'COT-GUID',
        rawLatitude: '10,775',
        rawLongitude: '106,701',
        poleType: 'Thép',
        address: 'Số 10',
      },
      {
        rowNumber: 3,
        rawRegion: 'q1-bn',
        towerCode: 'COT-CODE',
        rawLatitude: '10.776',
        rawLongitude: '106.702',
        poleType: '',
        address: '',
      },
      {
        rowNumber: 4,
        rawRegion: 'Phường Thảo Điền, Quận 2',
        towerCode: 'COT-NAME',
        rawLatitude: '10.801',
        rawLongitude: '106.733',
        poleType: '',
        address: '',
      },
      {
        rowNumber: 5,
        rawRegion: 'P. Bến Nghé, Q. 1, HCM',
        towerCode: 'COT-SHORT',
        rawLatitude: '10.779',
        rawLongitude: '106.705',
        poleType: '',
        address: '',
      },
      {
        rowNumber: 6,
        rawRegion: 'Khu vực lạ',
        towerCode: 'COT-DB-DUP',
        rawLatitude: '95',
        rawLongitude: '200',
        poleType: '',
        address: '',
      },
      {
        rowNumber: 7,
        rawRegion: 'Q1-BN',
        towerCode: 'COT-CODE',
        rawLatitude: 'abc',
        rawLongitude: '106.7',
        poleType: '',
        address: '',
      },
    ];

    const validated = validateTowerImportRows(rawRows, regions, new Set(['COT-DB-DUP']));

    expect(validated[0].isValid).toBe(true);
    expect(validated[0].resolvedRegionId).toBe('11111111-1111-1111-1111-111111111111');
    expect(validated[0].latitude).toBeCloseTo(10.775, 5);

    expect(validated[1].isValid).toBe(true);
    expect(validated[1].resolvedRegionId).toBe('11111111-1111-1111-1111-111111111111');

    expect(validated[2].isValid).toBe(true);
    expect(validated[2].resolvedRegionId).toBe('22222222-2222-2222-2222-222222222222');

    expect(validated[3].isValid).toBe(true);
    expect(validated[3].resolvedRegionId).toBe('11111111-1111-1111-1111-111111111111');

    expect(validated[4].isValid).toBe(false);
    expect(validated[4].errors).toEqual([
      'Không tìm thấy khu vực hợp lệ',
      'Trùng mã cột đã có',
      'Vĩ độ phải nằm trong [-90, 90]',
      'Kinh độ phải nằm trong [-180, 180]',
    ]);

    expect(validated[5].isValid).toBe(false);
    expect(validated[5].errors).toEqual(['Trùng mã trong file', 'Vĩ độ không hợp lệ']);
  });

  it('builds a clean RFC4180 CSV containing only valid rows with RegionId GUID in column A', async () => {
    const validated = validateTowerImportRows(
      [
        {
          rowNumber: 2,
          rawRegion: 'Q2-TD',
          towerCode: 'COT-OK',
          rawLatitude: '10.801',
          rawLongitude: '106.733',
          poleType: 'Thép đơn thân',
          address: 'Số 5, Đường Xuân Thủy',
        },
        {
          rowNumber: 3,
          rawRegion: 'Không tồn tại',
          towerCode: 'COT-BAD',
          rawLatitude: '10.8',
          rawLongitude: '106.7',
          poleType: '',
          address: '',
        },
      ],
      regions,
      new Set(),
    );

    const file = buildCleanImportFile(validated);
    const content = await file.text();
    const lines = content.split('\r\n');
    expect(lines).toEqual([
      'RegionId,TowerCode,Latitude,Longitude,PoleType,Address',
      '22222222-2222-2222-2222-222222222222,COT-OK,10.801,106.733,Thép đơn thân,"Số 5, Đường Xuân Thủy"',
    ]);
  });
});
