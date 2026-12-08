import { TransmissionLineSummary } from '../../../models/lines.models';

const MAX_TOWER_CODE_LENGTH = 50;
const MIN_LATITUDE = -90;
const MAX_LATITUDE = 90;
const MIN_LONGITUDE = -180;
const MAX_LONGITUDE = 180;

/** Header chuẩn BE-REQ-201 FR-003 (Q2a); `SequenceOrder` để trống thì BE tự đánh nối tiếp. */
export const TOWER_IMPORT_HEADER = [
  'TransmissionLineCode',
  'TowerCode',
  'Latitude',
  'Longitude',
  'TowerType',
  'Address',
  'SequenceOrder',
] as const;

const ZIP_EOCD_SIGNATURE = 0x06054b50;
const ZIP_CD_SIGNATURE = 0x02014b50;
const ZIP_LOCAL_SIGNATURE = 0x04034b50;
const ZIP_METHOD_STORE = 0;
const ZIP_METHOD_DEFLATE = 8;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder('utf-8');

export interface RawTowerImportRow {
  readonly rowNumber: number;
  readonly rawLineCode: string;
  readonly towerCode: string;
  readonly rawLatitude: string;
  readonly rawLongitude: string;
  readonly towerType: string;
  readonly address: string;
  readonly rawSequenceOrder: string;
}

export interface ValidatedTowerImportRow extends RawTowerImportRow {
  readonly resolvedLineId: string;
  readonly resolvedLineCode: string;
  readonly resolvedLineName: string;
  readonly latitude: number | null;
  readonly longitude: number | null;
  /** `null` = để trống, BE tự đánh thứ tự nối tiếp. */
  readonly sequenceOrder: number | null;
  readonly errors: readonly string[];
  readonly isValid: boolean;
}

/** Khóa duy nhất của cột trong V3: `(TransmissionLineId, TowerCode)` — cùng mã được phép ở tuyến khác. */
export function towerImportKey(transmissionLineId: string, towerCode: string): string {
  return `${transmissionLineId.trim().toLowerCase()}|${compactLower(towerCode)}`;
}

/** Đọc văn bản CSV (tự nhận dấu phẩy hoặc chấm phẩy, hỗ trợ dấu ngoặc kép RFC 4180). */
export function parseCsvRows(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, '');
  if (!clean.trim()) return [];

  const delimiter = detectCsvDelimiter(clean);
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = '';
  let inQuotes = false;

  for (let i = 0; i < clean.length; i++) {
    const ch = clean[i];
    if (inQuotes) {
      if (ch === '"' && clean[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(cell);
      cell = '';
    } else if (ch === '\r' || ch === '\n') {
      if (ch === '\r' && clean[i + 1] === '\n') i++;
      row.push(cell);
      pushNonEmptyCsvRow(rows, row);
      row = [];
      cell = '';
    } else {
      cell += ch;
    }
  }

  row.push(cell);
  pushNonEmptyCsvRow(rows, row);
  return rows;
}

/** Giải nén tệp Excel .xlsx (STORE/DEFLATE) và đọc toàn bộ ô của sheet đầu tiên. */
export async function parseXlsxRows(buffer: ArrayBuffer): Promise<string[][]> {
  const entries = await extractZipTextEntries(buffer);
  const sharedXml = findEntryIgnoreCase(entries, 'xl/sharedStrings.xml');
  const sharedStrings = sharedXml ? parseSharedStringsXml(sharedXml) : [];

  const sheetXml =
    findEntryIgnoreCase(entries, 'xl/worksheets/sheet1.xml') ?? findFirstWorksheetEntry(entries);
  if (!sheetXml) {
    throw new Error('Không tìm thấy trang tính dữ liệu trong tệp Excel.');
  }

  return parseWorksheetXml(sheetXml, sharedStrings);
}

/** Đọc tệp .xlsx hoặc .csv từ người dùng, bỏ qua dòng 1 tiêu đề và trả các dòng dữ liệu A..G. */
export async function parseTowerImportFile(file: File): Promise<readonly RawTowerImportRow[]> {
  const name = file.name.toLowerCase();
  const isCsv = name.endsWith('.csv') || file.type.includes('csv');
  const isXlsx = name.endsWith('.xlsx') || file.type.includes('spreadsheetml');

  if (!isCsv && !isXlsx) {
    throw new Error('Định dạng tệp không hợp lệ. Vui lòng chọn tệp .xlsx hoặc .csv.');
  }

  const rawRows = isCsv ? parseCsvRows(await file.text()) : await parseXlsxRows(await file.arrayBuffer());
  const mapped: RawTowerImportRow[] = [];

  for (let i = 1; i < rawRows.length; i++) {
    const cols = rawRows[i];
    const row: RawTowerImportRow = {
      rowNumber: i + 1,
      rawLineCode: (cols[0] ?? '').trim(),
      towerCode: (cols[1] ?? '').trim(),
      rawLatitude: (cols[2] ?? '').trim(),
      rawLongitude: (cols[3] ?? '').trim(),
      towerType: (cols[4] ?? '').trim(),
      address: (cols[5] ?? '').trim(),
      rawSequenceOrder: (cols[6] ?? '').trim(),
    };
    const cells = [row.rawLineCode, row.towerCode, row.rawLatitude, row.rawLongitude, row.towerType, row.address, row.rawSequenceOrder];
    if (cells.some(Boolean)) mapped.push(row);
  }

  return mapped;
}

/**
 * Đối chiếu từng dòng với danh mục tuyến (theo `LineCode`) và cột hiện có (`towerImportKey`).
 * Chỉ để xem trước; BE vẫn là nơi quyết định cuối cùng (bỏ qua dòng lỗi, trả `skippedCount`).
 */
export function validateTowerImportRows(
  rows: readonly RawTowerImportRow[],
  lines: readonly TransmissionLineSummary[],
  existingTowerKeys: ReadonlySet<string>,
): readonly ValidatedTowerImportRow[] {
  const lineIndex = new Map(lines.map((line) => [compactLower(line.lineCode), line] as const));
  const seenInFile = new Set<string>();

  return rows.map((row) => {
    const errors: string[] = [];

    const matchedLine = lineIndex.get(compactLower(row.rawLineCode)) ?? null;
    if (!row.rawLineCode) {
      errors.push('Thiếu mã tuyến');
    } else if (!matchedLine) {
      errors.push('Không tìm thấy tuyến trong phạm vi của bạn');
    }

    errors.push(...towerCodeErrors(row.towerCode, matchedLine, existingTowerKeys, seenInFile));

    const latitude = parseDecimalCoordinate(row.rawLatitude);
    errors.push(...coordinateErrors(latitude, 'Vĩ độ', MIN_LATITUDE, MAX_LATITUDE));

    const longitude = parseDecimalCoordinate(row.rawLongitude);
    errors.push(...coordinateErrors(longitude, 'Kinh độ', MIN_LONGITUDE, MAX_LONGITUDE));

    const sequenceOrder = parseSequenceOrder(row.rawSequenceOrder);
    if (row.rawSequenceOrder && sequenceOrder === null) {
      errors.push('Thứ tự phải là số nguyên từ 1 trở lên');
    }

    return {
      ...row,
      resolvedLineId: matchedLine?.id ?? '',
      resolvedLineCode: matchedLine?.lineCode ?? '',
      resolvedLineName: matchedLine?.name ?? '',
      latitude,
      longitude,
      sequenceOrder,
      errors,
      isValid: errors.length === 0,
    };
  });
}

/** Dựng tệp CSV sạch 7 cột chuẩn chỉ gồm các dòng hợp lệ, mã tuyến lấy đúng theo danh mục. */
export function buildCleanImportFile(
  rows: readonly ValidatedTowerImportRow[],
  fileName = 'towers-import-clean.csv',
): File {
  const lines = [TOWER_IMPORT_HEADER.join(',')];

  for (const row of rows) {
    if (!row.isValid || !row.resolvedLineCode || row.latitude === null || row.longitude === null) continue;
    lines.push(
      [
        escapeCsvCell(row.resolvedLineCode),
        escapeCsvCell(row.towerCode),
        escapeCsvCell(String(row.latitude)),
        escapeCsvCell(String(row.longitude)),
        escapeCsvCell(row.towerType),
        escapeCsvCell(row.address),
        row.sequenceOrder === null ? '' : String(row.sequenceOrder),
      ].join(','),
    );
  }

  return new File([lines.join('\r\n')], fileName, { type: 'text/csv;charset=utf-8' });
}

/** Mã tuyến mẫu khi người dùng chưa có tuyến nào (chỉ là chữ trong file mẫu, không gửi lên BE). */
const SAMPLE_LINE_CODE = 'TUYEN-110KV-01';

/** Tạo tệp Excel .xlsx mẫu chuẩn OOXML (0 thư viện ngoài) kèm 1 dòng ví dụ từ tuyến đầu tiên. */
export function buildTowerSampleXlsx(lines: readonly TransmissionLineSummary[]): Blob {
  const sampleLine = lines[0]?.lineCode || SAMPLE_LINE_CODE;
  const sheetXml = buildSampleWorksheetXml([
    [...TOWER_IMPORT_HEADER],
    [sampleLine, 'COT-MAU-01', 21.028511, 105.804817, 'Thép đơn thân', 'Số 1 Đường mẫu', 1],
  ]);

  const files: readonly ZipInputEntry[] = [
    {
      name: '[Content_Types].xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
        '<Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>' +
        '<Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>' +
        '</Types>',
    },
    {
      name: '_rels/.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/workbook.xml',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" ' +
        'xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">' +
        '<sheets><sheet name="Towers" sheetId="1" r:id="rId1"/></sheets>' +
        '</workbook>',
    },
    {
      name: 'xl/_rels/workbook.xml.rels',
      content:
        '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
        '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>' +
        '</Relationships>',
    },
    {
      name: 'xl/worksheets/sheet1.xml',
      content: sheetXml,
    },
  ];

  const zipBytes = buildStoreZip(files);
  return new Blob([zipBytes.buffer as ArrayBuffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

function detectCsvDelimiter(text: string): ',' | ';' {
  let commas = 0;
  let semicolons = 0;
  let inQuotes = false;

  for (const ch of text) {
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (!inQuotes && (ch === '\r' || ch === '\n')) {
      break;
    } else if (!inQuotes && ch === ',') {
      commas++;
    } else if (!inQuotes && ch === ';') {
      semicolons++;
    }
  }

  return semicolons > commas ? ';' : ',';
}

function pushNonEmptyCsvRow(rows: string[][], row: string[]): void {
  if (row.some((cell) => cell.trim() !== '')) {
    rows.push(row);
  }
}

function escapeCsvCell(value: string): string {
  if (!/[",\r\n]/.test(value)) return value;
  return `"${value.replace(/"/g, '""')}"`;
}

function compactLower(value: string): string {
  return value.trim().replace(/\s+/g, ' ').toLowerCase();
}

function towerCodeErrors(
  towerCode: string,
  line: TransmissionLineSummary | null,
  existingKeys: ReadonlySet<string>,
  seenInFile: Set<string>,
): string[] {
  if (!towerCode) return ['Thiếu mã cột'];
  if (towerCode.length > MAX_TOWER_CODE_LENGTH) return ['Mã cột vượt quá 50 ký tự'];
  if (!line) return [];

  const key = towerImportKey(line.id, towerCode);
  if (existingKeys.has(key)) return ['Trùng mã cột đã có trên tuyến'];
  if (seenInFile.has(key)) return ['Trùng mã cột trong file'];
  seenInFile.add(key);
  return [];
}

function coordinateErrors(value: number | null, label: string, min: number, max: number): string[] {
  if (value === null) return [`${label} không hợp lệ`];
  if (value < min || value > max) return [`${label} phải nằm trong [${min}, ${max}]`];
  return [];
}

function parseSequenceOrder(raw: string): number | null {
  if (!/^\d+$/.test(raw.trim())) return null;
  const parsed = Number(raw.trim());
  return parsed >= 1 ? parsed : null;
}

function parseDecimalCoordinate(raw: string): number | null {
  const normalized = raw.trim().replace(',', '.');
  if (!normalized) return null;
  const parsed = Number(normalized);
  return Number.isFinite(parsed) ? parsed : null;
}

async function extractZipTextEntries(buffer: ArrayBuffer): Promise<ReadonlyMap<string, string>> {
  const bytes = new Uint8Array(buffer);
  const view = new DataView(buffer);
  const eocdOffset = findEocdOffset(view);
  if (eocdOffset < 0) {
    throw new Error('Tệp Excel không hợp lệ (không tìm thấy cấu trúc ZIP).');
  }

  const entryCount = view.getUint16(eocdOffset + 10, true);
  let cursor = view.getUint32(eocdOffset + 16, true);
  const result = new Map<string, string>();

  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > view.byteLength || view.getUint32(cursor, true) !== ZIP_CD_SIGNATURE) {
      break;
    }

    const method = view.getUint16(cursor + 10, true);
    const compressedSize = view.getUint32(cursor + 20, true);
    const nameLen = view.getUint16(cursor + 28, true);
    const extraLen = view.getUint16(cursor + 30, true);
    const commentLen = view.getUint16(cursor + 32, true);
    const localHeaderOffset = view.getUint32(cursor + 42, true);
    const entryName = textDecoder.decode(bytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;

    const lower = entryName.toLowerCase();
    if (!lower.endsWith('.xml') || (!lower.includes('sharedstrings') && !lower.includes('worksheets/sheet'))) {
      continue;
    }

    const contentBytes = await readZipEntryData(bytes, view, localHeaderOffset, method, compressedSize);
    result.set(entryName, textDecoder.decode(contentBytes));
  }

  return result;
}

function findEocdOffset(view: DataView): number {
  const minOffset = Math.max(0, view.byteLength - 65_557);
  for (let pos = view.byteLength - 22; pos >= minOffset; pos--) {
    if (view.getUint32(pos, true) === ZIP_EOCD_SIGNATURE) {
      return pos;
    }
  }
  return -1;
}

async function readZipEntryData(
  bytes: Uint8Array,
  view: DataView,
  localHeaderOffset: number,
  method: number,
  compressedSize: number,
): Promise<Uint8Array> {
  if (localHeaderOffset + 30 > view.byteLength || view.getUint32(localHeaderOffset, true) !== ZIP_LOCAL_SIGNATURE) {
    throw new Error('Cấu trúc dữ liệu bên trong tệp Excel bị hỏng.');
  }

  const localNameLen = view.getUint16(localHeaderOffset + 26, true);
  const localExtraLen = view.getUint16(localHeaderOffset + 28, true);
  const dataStart = localHeaderOffset + 30 + localNameLen + localExtraLen;
  const payload = bytes.subarray(dataStart, dataStart + compressedSize);

  if (method === ZIP_METHOD_STORE) {
    return payload;
  }
  if (method === ZIP_METHOD_DEFLATE) {
    return inflateRawBytes(payload);
  }
  throw new Error(`Không hỗ trợ phương thức nén ZIP (${method}) trong tệp Excel.`);
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Trình duyệt hiện tại chưa hỗ trợ giải nén .xlsx trực tiếp.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const stream = new ReadableStream<BufferSource>({
    start(controller) {
      controller.enqueue(copy);
      controller.close();
    },
  }).pipeThrough(new DecompressionStream('deflate-raw'));

  const buffer = await new Response(stream).arrayBuffer();
  return new Uint8Array(buffer);
}

function findEntryIgnoreCase(entries: ReadonlyMap<string, string>, targetPath: string): string | null {
  const target = targetPath.toLowerCase();
  for (const [name, content] of entries) {
    if (name.toLowerCase() === target) return content;
  }
  return null;
}

function findFirstWorksheetEntry(entries: ReadonlyMap<string, string>): string | null {
  const sheetNames = Array.from(entries.keys())
    .filter((name) => /^xl\/worksheets\/sheet\d*\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  return sheetNames.length ? (entries.get(sheetNames[0]) ?? null) : null;
}

function parseSharedStringsXml(xml: string): string[] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const items = Array.from(doc.getElementsByTagName('si'));
  return items.map((si) => {
    const texts = Array.from(si.getElementsByTagName('t'));
    return texts.map((node) => node.textContent ?? '').join('');
  });
}

function parseWorksheetXml(xml: string, sharedStrings: readonly string[]): string[][] {
  const doc = new DOMParser().parseFromString(xml, 'application/xml');
  const rowNodes = Array.from(doc.getElementsByTagName('row'));
  const rows: string[][] = [];

  for (const rowNode of rowNodes) {
    const rowValues: string[] = [];
    const cells = Array.from(rowNode.getElementsByTagName('c'));

    for (let idx = 0; idx < cells.length; idx++) {
      const cell = cells[idx];
      const ref = cell.getAttribute('r');
      const colIndex = ref ? columnIndexFromRef(ref) : idx;
      const cellType = cell.getAttribute('t') ?? '';
      let value: string;

      if (cellType === 's') {
        const vText = cell.getElementsByTagName('v')[0]?.textContent ?? '';
        const ssIndex = Number(vText);
        value = Number.isInteger(ssIndex) ? (sharedStrings[ssIndex] ?? '') : '';
      } else if (cellType === 'inlineStr') {
        const tNodes = Array.from(cell.getElementsByTagName('t'));
        value = tNodes.map((node) => node.textContent ?? '').join('');
      } else {
        value = cell.getElementsByTagName('v')[0]?.textContent ?? '';
      }

      rowValues[colIndex] = value;
    }

    for (let i = 0; i < rowValues.length; i++) {
      if (rowValues[i] === undefined) rowValues[i] = '';
    }

    if (rowValues.some((cell) => cell.trim() !== '')) {
      rows.push(rowValues);
    }
  }

  return rows;
}

function columnIndexFromRef(cellRef: string): number {
  const match = cellRef.match(/^([A-Za-z]+)/);
  if (!match) return 0;
  let col = 0;
  const letters = match[1].toUpperCase();
  for (let i = 0; i < letters.length; i++) {
    col = col * 26 + (letters.charCodeAt(i) - 64);
  }
  return Math.max(0, col - 1);
}

function buildSampleWorksheetXml(rows: readonly (readonly (string | number)[])[]): string {
  const rowXml = rows
    .map((row, rIdx) => {
      const rowNum = rIdx + 1;
      const cellsXml = row
        .map((val, cIdx) => {
          const ref = `${String.fromCharCode(65 + cIdx)}${rowNum}`;
          if (typeof val === 'number') {
            return `<c r="${ref}"><v>${val}</v></c>`;
          }
          return `<c r="${ref}" t="inlineStr"><is><t>${escapeXml(val)}</t></is></c>`;
        })
        .join('');
      return `<row r="${rowNum}">${cellsXml}</row>`;
    })
    .join('');

  return (
    '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>' +
    '<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">' +
    `<sheetData>${rowXml}</sheetData>` +
    '</worksheet>'
  );
}

function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

interface ZipInputEntry {
  readonly name: string;
  readonly content: string;
}

function buildStoreZip(entries: readonly ZipInputEntry[]): Uint8Array {
  const localParts: Uint8Array[] = [];
  const centralParts: Uint8Array[] = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = textEncoder.encode(entry.name);
    const dataBytes = textEncoder.encode(entry.content);
    const crc = crc32(dataBytes);

    const localHeader = new Uint8Array(30 + nameBytes.length);
    const localView = new DataView(localHeader.buffer);
    localView.setUint32(0, ZIP_LOCAL_SIGNATURE, true);
    localView.setUint16(4, 20, true);
    localView.setUint16(8, ZIP_METHOD_STORE, true);
    localView.setUint32(14, crc, true);
    localView.setUint32(18, dataBytes.length, true);
    localView.setUint32(22, dataBytes.length, true);
    localView.setUint16(26, nameBytes.length, true);
    localHeader.set(nameBytes, 30);

    localParts.push(localHeader, dataBytes);

    const centralHeader = new Uint8Array(46 + nameBytes.length);
    const cdView = new DataView(centralHeader.buffer);
    cdView.setUint32(0, ZIP_CD_SIGNATURE, true);
    cdView.setUint16(4, 20, true);
    cdView.setUint16(6, 20, true);
    cdView.setUint16(10, ZIP_METHOD_STORE, true);
    cdView.setUint32(16, crc, true);
    cdView.setUint32(20, dataBytes.length, true);
    cdView.setUint32(24, dataBytes.length, true);
    cdView.setUint16(28, nameBytes.length, true);
    cdView.setUint32(42, offset, true);
    centralHeader.set(nameBytes, 46);

    centralParts.push(centralHeader);
    offset += localHeader.length + dataBytes.length;
  }

  const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);
  const eocd = new Uint8Array(22);
  const eocdView = new DataView(eocd.buffer);
  eocdView.setUint32(0, ZIP_EOCD_SIGNATURE, true);
  eocdView.setUint16(8, entries.length, true);
  eocdView.setUint16(10, entries.length, true);
  eocdView.setUint32(12, centralSize, true);
  eocdView.setUint32(16, offset, true);

  return concatBytes([...localParts, ...centralParts, eocd]);
}

function concatBytes(chunks: readonly Uint8Array[]): Uint8Array {
  const total = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
  const out = new Uint8Array(total);
  let pos = 0;
  for (const chunk of chunks) {
    out.set(chunk, pos);
    pos += chunk.length;
  }
  return out;
}

function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}
