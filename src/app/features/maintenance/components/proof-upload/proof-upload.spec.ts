import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MaintenanceProof } from '../../../../models/maintenance.models';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { MAX_PROOF_BYTES, proofFileProblem, ProofUpload } from './proof-upload';

interface UploadHarness {
  onFilesSelected(event: Event): void;
  pending(): readonly { file: File }[];
}

const fileEvent = (...files: File[]): Event => ({ target: { files, value: 'x' } }) as unknown as Event;
const image = (name: string) => new File(['img'], name, { type: 'image/jpeg' });

describe('proofFileProblem', () => {
  it('accepts the backend extensions only', () => {
    expect(proofFileProblem(image('a.JPG'))).toBeNull();
    expect(proofFileProblem(image('a.webp'))).toBeNull();
    expect(proofFileProblem(new File(['x'], 'a.pdf'))).toContain('chỉ hỗ trợ ảnh');
    expect(proofFileProblem(new File([], 'a.png'))).toContain('rỗng');
  });

  it('rejects files over 50MB', () => {
    const big = image('big.jpg');
    Object.defineProperty(big, 'size', { value: MAX_PROOF_BYTES + 1 });
    expect(proofFileProblem(big)).toContain('50MB');
  });
});

describe('ProofUpload (V3 Before/After)', () => {
  let fixture: ComponentFixture<ProofUpload>;
  let api: { uploadProof: ReturnType<typeof vi.fn> };
  const proof = (id: string, proofType: 'Before' | 'After'): MaintenanceProof => ({
    id,
    proofType,
    fileUrl: `https://img/${id}.jpg`,
    technicianNotes: 'ok',
    uploadedAt: '2026-12-07T00:00:00Z',
  });

  const el = () => fixture.nativeElement as HTMLElement;
  const setProofType = (value: string) => {
    const select = el().querySelector('#proof-type') as HTMLSelectElement;
    select.value = value;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const setNotes = (value: string) => {
    const textarea = el().querySelector('#proof-notes') as HTMLTextAreaElement;
    textarea.value = value;
    textarea.dispatchEvent(new Event('input'));
    fixture.detectChanges();
  };
  const clickUpload = () => {
    const btn = Array.from(el().querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Tải lên'),
    ) as HTMLButtonElement;
    btn.click();
    fixture.detectChanges();
  };

  beforeEach(async () => {
    api = { uploadProof: vi.fn() };
    TestBed.configureTestingModule({
      imports: [ProofUpload],
      providers: [{ provide: MaintenanceApi, useValue: api }],
    });
    fixture = TestBed.createComponent(ProofUpload);
    fixture.componentRef.setInput('ticketId', 't1');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('requires selecting Before or After proofType before uploading and shows role=alert error if omitted', () => {
    const component = fixture.componentInstance as unknown as UploadHarness;
    component.onFilesSelected(fileEvent(image('before.jpg')));
    fixture.detectChanges();

    const select = el().querySelector('#proof-type') as HTMLSelectElement | null;
    expect(select).not.toBeNull();
    expect(select?.textContent).toContain('Trước sửa');
    expect(select?.textContent).toContain('Sau sửa');

    clickUpload();

    expect(api.uploadProof).not.toHaveBeenCalled();
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('loại ảnh');
  });

  it('uploads selected images with explicit Before and After proofType and emits uploaded proofs', () => {
    api.uploadProof.mockImplementation((_id: string, file: File, _notes: string, type: 'Before' | 'After') =>
      of(proof(file.name, type)),
    );
    const emitted: MaintenanceProof[] = [];
    fixture.componentInstance.uploaded.subscribe((value) => emitted.push(value));
    const component = fixture.componentInstance as unknown as UploadHarness;

    component.onFilesSelected(fileEvent(image('a.jpg'), new File(['x'], 'notes.txt'), image('b.png')));
    fixture.detectChanges();
    expect(component.pending().map((item) => item.file.name)).toEqual(['a.jpg', 'b.png']);
    expect(el().textContent).toContain('notes.txt: chỉ hỗ trợ ảnh');
    expect(el().querySelectorAll('.proof-preview').length).toBe(2);

    setProofType('Before');
    setNotes('Trước khi thay sứ');
    clickUpload();

    expect(api.uploadProof).toHaveBeenCalledTimes(2);
    expect(api.uploadProof).toHaveBeenCalledWith('t1', expect.any(File), 'Trước khi thay sứ', 'Before');
    expect(emitted.map((item) => [item.id, item.proofType])).toEqual([
      ['a.jpg', 'Before'],
      ['b.png', 'Before'],
    ]);
    expect(component.pending()).toEqual([]);

    component.onFilesSelected(fileEvent(image('after.jpg')));
    fixture.detectChanges();
    setProofType('After');
    setNotes('Đã thay sứ xong');
    clickUpload();

    expect(api.uploadProof).toHaveBeenLastCalledWith('t1', expect.any(File), 'Đã thay sứ xong', 'After');
  });

  it('keeps unuploaded files and surfaces backend 400/403 errors via role=alert', () => {
    api.uploadProof.mockReturnValue(
      throwError(() => ({
        status: 403,
        error: { errorCode: 'TICKET_WORK_REQUIRES_TECHNICIAN', message: 'Forbidden' },
      })),
    );
    const component = fixture.componentInstance as unknown as UploadHarness;
    component.onFilesSelected(fileEvent(image('a.jpg')));
    fixture.detectChanges();
    setProofType('After');
    clickUpload();

    expect(component.pending().length).toBe(1);
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('kỹ thuật viên');
  });
});
