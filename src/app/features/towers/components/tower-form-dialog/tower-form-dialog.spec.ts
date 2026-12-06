import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TowerSummary, TowerUpsertRequest } from '../../../../models/assets.models';
import { TransmissionLineSummary } from '../../../../models/lines.models';
import { TowerFormDialog } from './tower-form-dialog';

const line: TransmissionLineSummary = {
  id: 'l1', regionId: 'r9', regionName: 'Khu vực tuyến', lineCode: 'L110-A', name: 'Tuyến A', voltageKv: 110,
  description: null, isActive: true, towerCount: 0, activeSpanCount: 0, createdAt: null, updatedAt: null,
};

describe('TowerFormDialog (FE-REQ-201)', () => {
  let fixture: ComponentFixture<TowerFormDialog>;
  let emitted: TowerUpsertRequest[];

  const setup = (tower: TowerSummary | null = null, linesError = '') => {
    TestBed.configureTestingModule({ imports: [TowerFormDialog] });
    fixture = TestBed.createComponent(TowerFormDialog);
    fixture.componentRef.setInput('tower', tower);
    fixture.componentRef.setInput('regions', [{ id: 'r9', name: 'Khu vực tuyến' }]);
    fixture.componentRef.setInput('lines', [line]);
    fixture.componentRef.setInput('linesError', linesError);
    emitted = [];
    fixture.componentInstance.submitted.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
  };

  const host = () => fixture.nativeElement as HTMLElement;
  const setValue = (selector: string, value: string) => {
    const el = host().querySelector<HTMLInputElement | HTMLSelectElement>(selector)!;
    el.value = value;
    el.dispatchEvent(new Event(el instanceof HTMLSelectElement ? 'change' : 'input'));
  };
  const submit = () => {
    host().querySelector('form')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
  };

  it('requires a transmission line before submitting', () => {
    setup();
    setValue('#tower-code', 'C-01');
    setValue('#tower-lat', '10.5');
    setValue('#tower-lng', '106.5');
    setValue('#tower-sequence', '1');
    submit();
    expect(emitted).toEqual([]);
    expect(host().textContent).toContain('Vui lòng chọn tuyến dây.');
  });

  it('sends transmissionLineId, region of the line, towerType and sequenceOrder (no poleType)', () => {
    setup();
    setValue('#tower-line', 'l1');
    setValue('#tower-code', ' C-01 ');
    setValue('#tower-lat', '10.5');
    setValue('#tower-lng', '106.5');
    setValue('#tower-sequence', '3');
    setValue('#tower-type', 'Néo');
    submit();
    expect(emitted).toEqual([{
      regionId: 'r9', transmissionLineId: 'l1', towerCode: 'C-01', towerType: 'Néo', address: undefined,
      latitude: 10.5, longitude: 106.5, sequenceOrder: 3, isActive: true,
    }]);
    expect(emitted[0]).not.toHaveProperty('poleType');
  });

  it('rejects sequenceOrder below 1', () => {
    setup();
    setValue('#tower-line', 'l1');
    setValue('#tower-code', 'C-01');
    setValue('#tower-lat', '10.5');
    setValue('#tower-lng', '106.5');
    setValue('#tower-sequence', '0');
    submit();
    expect(emitted).toEqual([]);
    expect(host().textContent).toContain('Thứ tự là số nguyên từ 1 trở lên.');
  });

  it('keeps the current active flag when editing an inactive tower', () => {
    setup({ id: 't1', regionId: 'r9', towerCode: 'C-01', latitude: 10, longitude: 106, transmissionLineId: 'l1', sequenceOrder: 2, isActive: false });
    submit();
    expect(emitted[0]).toEqual(expect.objectContaining({ transmissionLineId: 'l1', sequenceOrder: 2, isActive: false }));
  });

  it('FR-002 / HC-02: blocks saving an edit when BE did not return isActive (no guessed status)', () => {
    setup({ id: 't1', regionId: 'r9', towerCode: 'C-01', latitude: 10, longitude: 106, transmissionLineId: 'l1', sequenceOrder: 2 });
    expect(host().querySelector('[role="alert"]')?.textContent).toContain('Thiếu dữ liệu trạng thái cột');
    submit();
    expect(emitted).toEqual([]);
  });

  it('shows a lines load error instead of an empty silent list', () => {
    setup(null, 'Không thể tải danh sách tuyến dây.');
    expect(host().querySelector('[role="alert"]')?.textContent).toContain('Không thể tải danh sách tuyến dây.');
  });
});
