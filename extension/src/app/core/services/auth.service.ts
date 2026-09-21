import { Injectable } from '@angular/core';

@Injectable({
  providedIn: 'root'
})
export class AuthService {
  private token: string | null = null;

  constructor() {
    this.loadToken();
  }

  private loadToken() {
    // Check if chrome.storage is available (we are in an extension)
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.get(['jwtToken'], (result: any) => {
        if (result['jwtToken']) {
          this.token = result['jwtToken'];
        }
      });
    } else {
      // Fallback for local web development
      this.token = localStorage.getItem('jwtToken');
    }
  }

  setToken(token: string) {
    this.token = token;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.set({ jwtToken: token });
    } else {
      localStorage.setItem('jwtToken', token);
    }
  }

  getToken(): string | null {
    return this.token;
  }

  logout() {
    this.token = null;
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.local) {
      chrome.storage.local.remove(['jwtToken']);
    } else {
      localStorage.removeItem('jwtToken');
    }
  }

  isLoggedIn(): boolean {
    return !!this.token;
  }
}
