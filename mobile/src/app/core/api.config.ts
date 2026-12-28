import { Capacitor } from '@capacitor/core';

export const API_URL_STORAGE_KEY = 'apiBaseUrl';

export function getDefaultApiBaseUrl(): string {
  if (Capacitor.getPlatform() === 'android') {
    return 'http://10.0.2.2:3000/api/v1';
  }
  return 'http://localhost:3000/api/v1';
}

export function getApiBaseUrl(): string {
  try {
    const saved = sessionStorage.getItem(API_URL_STORAGE_KEY)?.trim();
    if (saved) return saved.replace(/\/+$/, '');
  } catch {
    // Ignore storage access errors in restricted webviews.
  }
  return getDefaultApiBaseUrl();
}

export function setApiBaseUrl(url: string): void {
  const cleaned = url.trim().replace(/\/+$/, '');
  if (!cleaned) {
    sessionStorage.removeItem(API_URL_STORAGE_KEY);
    return;
  }
  sessionStorage.setItem(API_URL_STORAGE_KEY, cleaned);
}
