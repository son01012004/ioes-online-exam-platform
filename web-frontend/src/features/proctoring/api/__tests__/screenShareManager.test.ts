import {
  screenSurfaceIsMonitor,
  scaledJpegDataUrl,
  type ScreenCaptureOptions,
} from '../screenShareManager'

describe('screenShareManager helpers', () => {
  it('accepts only entire-monitor display surfaces', () => {
    expect(screenSurfaceIsMonitor('monitor')).toBe(true)
    expect(screenSurfaceIsMonitor('browser')).toBe(false)
    expect(screenSurfaceIsMonitor('window')).toBe(false)
    expect(screenSurfaceIsMonitor(undefined)).toBe(false)
  })

  it('uses compressed 1280x720 jpeg settings', () => {
    const options: ScreenCaptureOptions = scaledJpegDataUrl.options
    expect(options.maxWidth).toBe(1280)
    expect(options.maxHeight).toBe(720)
    expect(options.quality).toBeGreaterThanOrEqual(0.5)
    expect(options.quality).toBeLessThanOrEqual(0.6)
  })
})
