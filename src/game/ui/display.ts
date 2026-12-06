/** Orientation locking is best-effort: iOS Safari and embedded previews may refuse it. */
export async function enterLandscape(element: HTMLElement | null) {
  if (!element) return;
  try {
    if (!document.fullscreenElement && element.requestFullscreen) await element.requestFullscreen();
  } catch { /* The portrait gate remains available if fullscreen is denied. */ }
  const orientation = screen.orientation as ScreenOrientation & { lock?: (value: string) => Promise<void> };
  try { await orientation?.lock?.("landscape"); } catch { /* Physical rotation is the cross-browser fallback. */ }
}

export function needsLandscape(width: number, height: number, touch: boolean) {
  return touch && width < height;
}