import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ToastService } from '../../../../core/toast/toast.service';
import { MaintenanceApi } from '../../data-access/maintenance-api';
import { ProofUpload } from './proof-upload';

interface UploadHarness {
  onFilesSelected(event: Event): void;
}

describe('ProofUpload success popup', () => {
  it('reports a finished upload with a success toast instead of a status line in the form', () => {
    const uploadProof = vi.fn(() => of({
      id: 'p1', proofType: 'After', fileUrl: 'https://img/p1.jpg', technicianNotes: 'ok', uploadedAt: '2026-12-07T00:00:00Z',
    }));
    TestBed.configureTestingModule({ imports: [ProofUpload], providers: [{ provide: MaintenanceApi, useValue: { uploadProof } }] });
    const toast = TestBed.inject(ToastService);
    const success = vi.spyOn(toast, 'success');
    const fixture = TestBed.createComponent(ProofUpload);
    fixture.componentRef.setInput('ticketId', 't1');
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;

    const notes = host.querySelector('#proof-notes') as HTMLTextAreaElement;
    notes.value = 'Sau sửa xong dây dẫn';
    notes.dispatchEvent(new Event('input'));
    const file = new File(['img'], 'a.jpg', { type: 'image/jpeg' });
    (fixture.componentInstance as unknown as UploadHarness).onFilesSelected({ target: { files: [file], value: 'x' } } as unknown as Event);
    fixture.detectChanges();
    Array.from(host.querySelectorAll('button')).find((b) => b.textContent?.includes('Tải lên'))!.click();
    fixture.detectChanges();

    expect(uploadProof).toHaveBeenCalledOnce();
    expect(success).toHaveBeenCalledWith('Đã tải lên 1 ảnh minh chứng.');
    expect(host.querySelector('[role="status"]')).toBeNull();
  });
});
