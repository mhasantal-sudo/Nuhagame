/**
 * Resolves backend API URLs so the app works identically on web
 * and inside the packaged Capacitor Android APK.
 *
 * - On web: returns relative paths (e.g. "/api/tts") pointing to the same server.
 * - On Capacitor Android APK: resolves against VITE_API_BASE_URL configured at build time
 *   (or falls back to relative path if unset).
 */

export function isCapacitorNative(): boolean {
  if (typeof window === 'undefined') return false;
  const cap = (window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor;
  if (cap && typeof cap.isNativePlatform === 'function') {
    return cap.isNativePlatform();
  }
  const proto = window.location.protocol;
  const host = window.location.hostname;
  return proto === 'capacitor:' || (host === 'localhost' && window.location.port === '' && /Android/i.test(navigator.userAgent));
}

export function getApiBaseUrl(): string {
  const configured =
    typeof import.meta !== 'undefined' && import.meta.env && typeof import.meta.env.VITE_API_BASE_URL === 'string'
      ? import.meta.env.VITE_API_BASE_URL.trim().replace(/\/+$/, '')
      : '';

  if (configured && /^https:\/\//i.test(configured)) {
    return configured;
  }
  // Allow localhost http only during explicit local dev testing
  if (configured && /^http:\/\/(localhost|127\.0\.0\.1|10\.0\.2\.2)(:\d+)?$/i.test(configured)) {
    return configured;
  }
  return '';
}

export function resolveApiUrl(path: string): string {
  const normalizedPath = path.startsWith('/') ? path : `/${path}`;
  const base = getApiBaseUrl();
  if (base) {
    return `${base}${normalizedPath}`;
  }
  return normalizedPath;
}
