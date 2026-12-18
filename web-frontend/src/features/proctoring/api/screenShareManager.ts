/**
 * Full-screen (entire monitor) capture for exam proctoring.
 * Uses getDisplayMedia with displaySurface: 'monitor' and emits compressed
 * JPEG snapshots (1280x720, quality 0.55) to keep bandwidth/RAM low.
 */
export interface ScreenCaptureOptions {
  maxWidth: number
  maxHeight: number
  quality: number
}

export const scaledJpegDataUrl = {
  options: { maxWidth: 1280, maxHeight: 720, quality: 0.55 } as ScreenCaptureOptions,
}

export function screenSurfaceIsMonitor(surface: string | undefined): boolean {
  return surface === 'monitor'
}

export class ScreenShareRejectedError extends Error {
  constructor(surface: string | undefined) {
    super(
      surface === 'browser'
        ? 'Bạn đã chọn một tab. Vui lòng chọn lại “Entire Screen / Toàn bộ màn hình”.'
        : surface === 'window'
          ? 'Bạn đã chọn một cửa sổ. Vui lòng chọn lại “Entire Screen / Toàn bộ màn hình”.'
          : 'Không xác định được màn hình được chia sẻ. Vui lòng chọn “Entire Screen / Toàn bộ màn hình”.'
    )
    this.name = 'ScreenShareRejectedError'
  }
}

type EndedHandler = () => void

class ScreenShareManager {
  private stream: MediaStream | null = null
  private video: HTMLVideoElement | null = null
  private canvas: HTMLCanvasElement | null = null
  private endedHandler: EndedHandler | null = null
  private starting: Promise<MediaStream> | null = null

  get active(): boolean {
    return !!this.stream?.getVideoTracks().some(track => track.readyState === 'live')
  }

  async start(onEnded: EndedHandler): Promise<MediaStream> {
    if (this.stream) return this.stream
    if (this.starting) return this.starting

    this.starting = navigator.mediaDevices
      .getDisplayMedia({
        video: { displaySurface: 'monitor', frameRate: { ideal: 5, max: 10 } } as MediaTrackConstraints & { displaySurface?: string },
        audio: false,
      })
      .then(stream => {
        const track = stream.getVideoTracks()[0]
        const surface = track?.getSettings()?.displaySurface
        if (!screenSurfaceIsMonitor(surface)) {
          stream.getTracks().forEach(t => t.stop())
          throw new ScreenShareRejectedError(surface)
        }
        this.stream = stream
        this.endedHandler = onEnded
        track.addEventListener('ended', this.handleEnded, { once: true })
        return stream
      })
      .finally(() => {
        this.starting = null
      })
    return this.starting
  }

  private handleEnded = (): void => {
    const handler = this.endedHandler
    this.stream = null
    this.endedHandler = null
    handler?.()
  }

  setOnEnded(handler: EndedHandler): void {
    this.endedHandler = handler
  }

  captureCompressedFrame(): string | null {
    if (!this.stream) return null
    if (!this.video) {
      this.video = document.createElement('video')
      this.video.autoplay = true
      this.video.muted = true
      this.video.playsInline = true
      this.video.style.display = 'none'
      document.body.appendChild(this.video)
    }
    if (!this.canvas) {
      this.canvas = document.createElement('canvas')
      this.canvas.style.display = 'none'
      document.body.appendChild(this.canvas)
    }
    if (this.video.srcObject !== this.stream) this.video.srcObject = this.stream
    if (this.video.videoWidth === 0 || this.video.videoHeight === 0) return null

    const { maxWidth, maxHeight, quality } = scaledJpegDataUrl.options
    const scale = Math.min(1, maxWidth / this.video.videoWidth, maxHeight / this.video.videoHeight)
    this.canvas.width = Math.max(1, Math.round(this.video.videoWidth * scale))
    this.canvas.height = Math.max(1, Math.round(this.video.videoHeight * scale))
    const ctx = this.canvas.getContext('2d')
    if (!ctx) return null
    ctx.drawImage(this.video, 0, 0, this.canvas.width, this.canvas.height)
    return this.canvas.toDataURL('image/jpeg', quality)
  }

  stop(): void {
    if (this.stream) {
      const track = this.stream.getVideoTracks()[0]
      track?.removeEventListener('ended', this.handleEnded)
      this.stream.getTracks().forEach(t => t.stop())
    }
    this.stream = null
    this.endedHandler = null
  }
}

export const screenShareManager = new ScreenShareManager()
