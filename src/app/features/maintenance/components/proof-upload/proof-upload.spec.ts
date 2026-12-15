import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { MaintenanceProof } from '../../../../models/maintenance.models';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { proofFileProblem, ProofUpload } from './proof-upload';

interface UploadHarness {
  onFilesSelected(event: Event): void;
  pending(): readonly { file: File }[];
}

const fileEvent = (...files: File[]): Event => ({ target: { files, value: 'x' } }) as unknown as Event;
const image = (name: string) => new File(['img'], name, { type: 'image/jpeg' });

describe('proofFileProblem', () => {
  it('accepts valid extension images regardless of client MB size so BE enforces Media:MaxUploadSizeMb', () => {
    expect(proofFileProblem(image('a.JPG'))).toBeNull();
    expect(proofFileProblem(image('a.webp'))).toBeNull();
    expect(proofFileProblem(new File(['x'], 'a.pdf'))).toContain('chỉ hỗ trợ ảnh');
    expect(proofFileProblem(new File([], 'a.png'))).toContain('rỗng');
    const large = image('large.jpg');
    Object.defineProperty(large, 'size', { value: 60 * 1024 * 1024 });
    expect(proofFileProblem(large)).toBeNull();
  });
});

describe('ProofUpload (BE-REQ-229 After-only)', () => {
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

  it('hides Before/After selector and guides After-only repair proof upload', () => {
    const component = fixture.componentInstance as unknown as UploadHarness;
    component.onFilesSelected(fileEvent(image('after.jpg')));
    fixture.detectChanges();

    expect(el().querySelector('#proof-type')).toBeNull();
    const hintText = el().querySelector('#proof-file-hint')?.textContent ?? '';
    expect(hintText).toContain('Cần ít nhất 1 ảnh sau sửa chữa');
    expect(hintText).not.toContain('Trước sửa');
  });

  it('uploads selected images as After proofs without proofType and emits uploaded proofs', () => {
    api.uploadProof.mockImplementation((_id: string, file: File) =>
      of(proof(file.name, 'After')),
    );
    const emitted: MaintenanceProof[] = [];
    fixture.componentInstance.uploaded.subscribe((value) => emitted.push(value));
    const component = fixture.componentInstance as unknown as UploadHarness;

    component.onFilesSelected(fileEvent(image('a.jpg'), new File(['x'], 'notes.txt'), image('b.png')));
    fixture.detectChanges();
    expect(component.pending().map((item) => item.file.name)).toEqual(['a.jpg', 'b.png']);
    expect(el().textContent).toContain('notes.txt: chỉ hỗ trợ ảnh');
    expect(el().querySelectorAll('.proof-preview').length).toBe(2);

    setNotes('Đã thay sứ xong');
    clickUpload();

    expect(api.uploadProof).toHaveBeenCalledTimes(2);
    expect(api.uploadProof).toHaveBeenCalledWith('t1', expect.any(File), 'Đã thay sứ xong');
    expect(emitted.map((item) => [item.id, item.proofType])).toEqual([
      ['a.jpg', 'After'],
      ['b.png', 'After'],
    ]);
    expect(component.pending()).toEqual([]);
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
    clickUpload();

    expect(component.pending().length).toBe(1);
    expect(el().querySelector('[role="alert"]')?.textContent).toContain('kỹ thuật viên');
  });
});
