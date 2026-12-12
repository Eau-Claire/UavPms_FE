export interface VideoResumeState {
  readonly currentTime: number;
  readonly wasPlaying: boolean;
}

export function isPresignedMediaUrl(_url: string | null | undefined): boolean {
  return false;
}

export function isAuthDeniedStatus(_error: unknown): boolean {
  return false;
}

export function captureVideoResumeState(_video: HTMLVideoElement | null | undefined): VideoResumeState | null {
  return null;
}

export function restoreVideoResumeState(
  _video: HTMLVideoElement | null | undefined,
  _state: VideoResumeState | null | undefined,
): void {
  // RED stub
}

export class SignedMediaRefreshGuard {
  beginRefresh(_key: string, _failedUrl: string | null | undefined): boolean {
    return false;
  }

  completeRefresh(_key: string): void {
    // RED stub
  }

  markDenied(): void {
    // RED stub
  }

  reset(): void {
    // RED stub
  }

  get denied(): boolean {
    return false;
  }
}
