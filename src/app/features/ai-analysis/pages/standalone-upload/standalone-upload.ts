import { DatePipe } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  ViewChild,
  inject,
  signal,
  ViewEncapsulation,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormBuilder, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Auth } from '../../../../core/auth/auth';
import { isAnalystRole, isManagerRole } from '../../../../core/auth/roles';
import { defectCategoryLabel } from '../../../../shared/status/status';
import { AiDetection, VideoTimelineMarker } from '../../data-access/ai-analysis-api';
import {
  AiAnalysisSessionStore,
  AnalysisWorkflowMode,
  StandaloneMediaPreview,
  StandaloneWorkflowStage,
} from '../../data-access/ai-analysis-session-store';

export type { AnalysisWorkflowMode, StandaloneMediaPreview, StandaloneWorkflowStage };

@Component({
  selector: 'app-standalone-upload',
  imports: [DatePipe, ReactiveFormsModule, RouterLink],
  templateUrl: './standalone-upload.html',
  styleUrl: './standalone-upload.scss',
  encapsulation: ViewEncapsulation.None,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class StandaloneUpload {
  private readonly store = inject(AiAnalysisSessionStore);
  private readonly auth = inject(Auth);
  private readonly fb = inject(FormBuilder);

  @ViewChild('videoPlayer') private readonly videoPlayer?: ElementRef<HTMLVideoElement>;
  @ViewChild('imageViewerContainer') private readonly imageViewerContainer?: ElementRef<HTMLDivElement>;

  protected readonly user = this.auth.user;

  // Toàn bộ state phiên & tiến trình đọc từ root store để giữ nguyên khi chuyển trang/tab
  protected readonly workflowMode = this.store.workflowMode;
  protected readonly workflowStage = this.store.workflowStage;
  protected readonly selectedFiles = this.store.selectedFiles;
  protected readonly activeMediaId = this.store.activeMediaId;
  protected readonly currentMedia = this.store.currentMedia;
  protected readonly allDetections = this.store.allDetections;
  protected readonly filteredDetections = this.store.filteredDetections;
  protected readonly selectedCategoryFilter = this.store.selectedCategoryFilter;
  protected readonly selectedDetection = this.store.selectedDetection;
  protected readonly showBoundingBoxes = this.store.showBoundingBoxes;
  protected readonly reviewNotes = this.store.reviewNotes;
  protected readonly reviewFeedback = this.store.reviewFeedback;
  protected readonly uploadSuccessResult = this.store.uploadSuccessResult;
  protected readonly videoTimelineMarkers = this.store.videoTimelineMarkers;
  protected readonly availableCategories = this.store.availableCategories;

  protected readonly isVideoPlaying = this.store.isVideoPlaying;
  protected readonly videoCurrentTime = this.store.videoCurrentTime;
  protected readonly videoDuration = this.store.videoDuration;
  protected readonly videoHoveredMarker = this.store.videoHoveredMarker;

  protected readonly uploading = this.store.uploading;
  protected readonly uploadProgress = this.store.progressPercent;
  protected readonly uploadError = this.store.uploadError;
  protected readonly processingStep = this.store.processingStep;
  protected readonly processingMessage = this.store.processingMessage;

  protected readonly isDragging = signal(false);

  protected readonly form = this.fb.nonNullable.group({
    notes: [this.store.formNotes()],
  });

  constructor() {
    this.form.valueChanges.pipe(takeUntilDestroyed()).subscribe((val) => {
      if (val.notes !== undefined) {
        this.store.formNotes.set(val.notes);
      }
    });
  }

  isAuthorized(): boolean {
    const role = this.user()?.role;
    return isManagerRole(role) || isAnalystRole(role);
  }

  onWorkflowModeChange(mode: AnalysisWorkflowMode): void {
    this.store.setWorkflowMode(mode);
  }

  onDragOver(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent): void {
    event.preventDefault();
    event.stopPropagation();
    this.isDragging.set(false);

    if (event.dataTransfer?.files?.length) {
      this.addFiles(Array.from(event.dataTransfer.files));
    }
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.addFiles(Array.from(input.files));
      input.value = '';
    }
  }

  onQuickFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    if (input.files?.length) {
      this.clearFiles();
      this.addFiles(Array.from(input.files));
      input.value = '';
    }
  }

  private addFiles(newFiles: readonly File[]): void {
    const isVideoMode = this.workflowMode() === 'video';
    const validFiles = newFiles.filter((file) =>
      isVideoMode ? file.type.startsWith('video/') : file.type.startsWith('image/'),
    );

    if (!validFiles.length) {
      this.store.uploadError.set(
        isVideoMode
          ? 'Vui lòng chọn các tệp định dạng video (.mp4, .avi, .mov, .webm).'
          : 'Vui lòng chọn các tệp định dạng hình ảnh (.jpg, .jpeg, .png, .webp).',
      );
      return;
    }

    this.store.uploadError.set(null);
    const existing = [...this.selectedFiles()];
    const startIndex = existing.length;

    const additions: StandaloneMediaPreview[] = validFiles.map((file, idx) => {
      const isVid = file.type.startsWith('video/');
      const url = URL.createObjectURL(file);
      const id = `media-${Date.now()}-${startIndex + idx}`;

      return {
        id,
        file,
        name: file.name,
        sizeFormatted: this.formatFileSize(file.size),
        previewUrl: url,
        thumbnailUrl: isVid ? '' : url,
        resolution: 'Đang đọc...',
        fps: isVid ? '30 FPS' : '-',
        duration: isVid ? 'Đang đọc...' : '-',
        durationSeconds: 0,
        kind: isVid ? 'video' : 'image',
        status: 'Sẵn sàng kiểm tra',
        progress: 0,
      };
    });

    const combined = [...existing, ...additions];
    this.store.setFiles(combined);
    this.store.selectMedia(combined[0]?.id ?? '');
    this.store.setWorkflowStage('ready');

    additions.forEach((item) => {
      if (item.kind === 'video') {
        this.extractVideoMetadataAndThumbnail(item);
      } else {
        this.extractImageMetadata(item);
      }
    });
  }

  private extractImageMetadata(item: StandaloneMediaPreview): void {
    const img = new Image();
    img.onload = () => {
      this.store.updateMedia(item.id, {
        resolution: `${img.naturalWidth} x ${img.naturalHeight}`,
        thumbnailUrl: item.previewUrl,
      });
    };
    img.onerror = () => {
      this.store.updateMedia(item.id, { resolution: '—' });
    };
    img.src = item.previewUrl;
  }

  private extractVideoMetadataAndThumbnail(item: StandaloneMediaPreview): void {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    video.src = item.previewUrl;

    video.onloadedmetadata = () => {
      const durSec = Math.round(video.duration || 60);
      const res =
        video.videoWidth && video.videoHeight
          ? `${video.videoWidth} x ${video.videoHeight}`
          : '1920 x 1080 (FHD)';
      const durLabel = this.formatTime(durSec);
      this.store.videoDuration.set(durSec);

      this.store.updateMedia(item.id, {
        resolution: res,
        duration: durLabel,
        durationSeconds: durSec,
        fps: '30 FPS (H.264)',
      });

      video.currentTime = Math.min(1.0, durSec / 4);
    };

    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = Math.min(480, video.videoWidth || 480);
        canvas.height = Math.min(270, video.videoHeight || 270);
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          const thumb = canvas.toDataURL('image/jpeg', 0.85);
          this.store.updateMedia(item.id, { thumbnailUrl: thumb });
        }
      } catch {
        this.store.updateMedia(item.id, { thumbnailUrl: item.previewUrl });
      }
    };
  }

  selectMedia(id: string): void {
    this.store.selectMedia(id);
  }

  removeFile(id: string, event?: Event): void {
    event?.stopPropagation();
    this.store.removeFile(id);
  }

  clearFiles(): void {
    this.store.clearFiles();
  }

  onSubmit(): void {
    this.store.startAnalysis(this.form.getRawValue().notes);
  }

  selectDetection(detection: AiDetection): void {
    this.store.selectDetection(detection);

    if (detection.mediaType === 'video' && detection.timestampSeconds !== null) {
      this.seekVideo(detection.timestampSeconds);
    }
  }

  seekVideo(seconds: number): void {
    const video = this.videoPlayer?.nativeElement;
    if (video) {
      video.currentTime = seconds;
      void video.play().catch(() => undefined);
    }
    this.store.videoCurrentTime.set(seconds);
  }

  toggleVideoPlay(): void {
    const video = this.videoPlayer?.nativeElement;
    if (!video) return;
    if (video.paused) {
      void video.play();
      this.store.isVideoPlaying.set(true);
    } else {
      video.pause();
      this.store.isVideoPlaying.set(false);
    }
  }

  onVideoTimeUpdate(): void {
    const video = this.videoPlayer?.nativeElement;
    if (!video) return;
    this.store.videoCurrentTime.set(video.currentTime);
    if (!this.videoDuration() && Number.isFinite(video.duration)) {
      this.store.videoDuration.set(video.duration);
    }
  }

  onTimelineScrub(event: MouseEvent): void {
    const target = event.currentTarget as HTMLElement;
    const rect = target.getBoundingClientRect();
    const clickX = event.clientX - rect.left;
    const percent = Math.max(0, Math.min(1, clickX / rect.width));
    const duration = this.videoDuration() || 60;
    const targetSeconds = percent * duration;
    this.seekVideo(targetSeconds);
  }

  setTimelineHoverMarker(marker: VideoTimelineMarker | null): void {
    this.store.videoHoveredMarker.set(marker);
  }

  reviewDetection(decision: 'Approved' | 'Rejected'): void {
    const current = this.selectedDetection();
    if (!current) return;

    const updated: AiDetection = {
      ...current,
      status: decision,
      analystNotes: this.reviewNotes(),
    };

    this.store.updateDetection(updated);
    this.store.setReviewFeedback(
      decision === 'Approved'
        ? 'Đã đánh dấu tạm là khuyết tật (chỉ lưu tạm trên trình duyệt, chưa ghi vào hệ thống).'
        : 'Đã đánh dấu tạm là không phải khuyết tật (chỉ lưu tạm trên trình duyệt, chưa ghi vào hệ thống).',
    );
  }

  onCategoryFilterChange(event: Event): void {
    const value = (event.target as HTMLSelectElement).value;
    this.store.setSelectedCategoryFilter(value);
  }

  onReviewNotesInput(event: Event): void {
    const value = (event.target as HTMLTextAreaElement).value;
    this.store.setReviewNotes(value);
  }

  setCategoryFilter(category: string): void {
    this.store.setSelectedCategoryFilter(category);
  }

  toggleBoundingBoxes(): void {
    this.store.toggleBoundingBoxes();
  }

  onReset(): void {
    this.store.resetSession();
    this.form.reset({ notes: '' });
  }

  formatTime(seconds: number): string {
    const total = Math.max(0, Math.floor(seconds));
    const minutes = Math.floor(total / 60);
    const remaining = total % 60;
    return `${minutes.toString().padStart(2, '0')}:${remaining.toString().padStart(2, '0')}`;
  }

  protected categoryCodeDisplay(code?: string | null): string {
    return code ? defectCategoryLabel(null, code) : '—';
  }

  private formatFileSize(bytes: number): string {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
}
