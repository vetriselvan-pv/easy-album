import { Capacitor } from '@capacitor/core';

const API_URL_STORAGE_KEY = 'ea_api_base_url';

export function getDefaultApiBaseUrl(): string {
  if (Capacitor.isNativePlatform() && Capacitor.getPlatform() === 'android') {
    return 'http://10.0.2.2:3000/api/v1';
  }
  return 'http://localhost:3000/api/v1';
}

export function getApiBaseUrl(): string {
  const custom = sessionStorage.getItem(API_URL_STORAGE_KEY)?.trim();
  if (custom) {
    return custom.replace(/\/+$/, '');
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
