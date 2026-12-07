export type CameraStatus =
  | 'idle'
  | 'requesting'
  | 'active'
  | 'paused'
  | 'permission-denied'
  | 'unavailable'
  | 'error';

export interface CameraDeviceOption {
  deviceId: string;
  label: string;
}

export class WebcamController {
  private stream: MediaStream | null = null;

  public async listVideoDevices(): Promise<CameraDeviceOption[]> {
    if (!navigator.mediaDevices || !navigator.mediaDevices.enumerateDevices) {
      return [];
    }
    const devices = await navigator.mediaDevices.enumerateDevices();
    return devices
      .filter((d) => d.kind === 'videoinput')
      .map((d, idx) => ({
        deviceId: d.deviceId,
        label: d.label || `Camera ${idx + 1}`,
      }));
  }

  public async start(
    videoEl: HTMLVideoElement,
    deviceId?: string,
  ): Promise<{ ok: true } | { ok: false; status: CameraStatus; message: string }> {
    this.stop(videoEl);

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return {
        ok: false,
        status: 'unavailable',
        message: 'This browser does not expose camera access (requires HTTPS or localhost).',
      };
    }

    try {
      const videoConstraints: MediaTrackConstraints = {
        width: { ideal: 640, max: 960 },
        height: { ideal: 480, max: 720 },
        frameRate: { ideal: 30, max: 30 },
        ...(deviceId ? { deviceId: { exact: deviceId } } : { facingMode: 'user' }),
      };

      const stream = await navigator.mediaDevices.getUserMedia({
        video: videoConstraints,
        audio: false,
      });

      this.stream = stream;
      videoEl.srcObject = stream;
      videoEl.muted = true;
      videoEl.playsInline = true;
      await videoEl.play();
      return { ok: true };
    } catch (err: unknown) {
      const domErr = err as { name?: string; message?: string };
      if (domErr.name === 'NotAllowedError' || domErr.name === 'PermissionDeniedError') {
        return {
          ok: false,
          status: 'permission-denied',
          message:
            'Camera permission was denied. Enable camera access in browser site settings, or test the interface using Sample Replay mode.',
        };
      }
      if (domErr.name === 'NotFoundError' || domErr.name === 'DevicesNotFoundError') {
        return {
          ok: false,
          status: 'unavailable',
          message: 'No camera device was detected on this device.',
        };
      }
      return {
        ok: false,
        status: 'error',
        message: domErr.message || 'Unable to start webcam stream.',
      };
    }
  }

  public stop(videoEl?: HTMLVideoElement | null): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }
    if (videoEl) {
      videoEl.pause();
      videoEl.srcObject = null;
    }
  }

  public isActive(): boolean {
    return this.stream !== null && this.stream.getTracks().some((t) => t.readyState === 'live');
  }
}
