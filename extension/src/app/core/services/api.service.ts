import { Injectable } from '@angular/core';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Observable, from, switchMap } from 'rxjs';
import { API_BASE_URL } from '../api.config';
import { AuthService } from './auth.service';

@Injectable({
  providedIn: 'root',
})
export class ApiService {
  private readonly baseUrl = API_BASE_URL;

  constructor(
    private http: HttpClient,
    private authService: AuthService,
  ) {}

  private getHeaders(): HttpHeaders {
    let headers = new HttpHeaders();
    const token = this.authService.getToken();
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  private withAuthHeaders<T>(
    customHeaders: HttpHeaders | undefined,
    requestFactory: (headers: HttpHeaders) => Observable<T>,
  ): Observable<T> {
    if (customHeaders) {
      return requestFactory(customHeaders);
    }
    if (this.authService.isSessionLoaded()) {
      return requestFactory(this.getHeaders());
    }
    return from(this.authService.ensureSessionLoaded()).pipe(
      switchMap(() => requestFactory(this.getHeaders())),
    );
  }

  get<T>(path: string, customHeaders?: HttpHeaders): Observable<T> {
    return this.withAuthHeaders(customHeaders, (headers) =>
      this.http.get<T>(`${this.baseUrl}${path}`, { headers }),
    );
  }

  post<T>(path: string, body: unknown, customHeaders?: HttpHeaders): Observable<T> {
    return this.withAuthHeaders(customHeaders, (headers) =>
      this.http.post<T>(`${this.baseUrl}${path}`, body, { headers }),
    );
  }

  put<T>(path: string, body: unknown, customHeaders?: HttpHeaders): Observable<T> {
    return this.withAuthHeaders(customHeaders, (headers) =>
      this.http.put<T>(`${this.baseUrl}${path}`, body, { headers }),
    );
  }

  patch<T>(path: string, body: unknown, customHeaders?: HttpHeaders): Observable<T> {
    return this.withAuthHeaders(customHeaders, (headers) =>
      this.http.patch<T>(`${this.baseUrl}${path}`, body, { headers }),
    );
  }

  delete<T>(path: string, customHeaders?: HttpHeaders): Observable<T> {
    return this.withAuthHeaders(customHeaders, (headers) =>
      this.http.delete<T>(`${this.baseUrl}${path}`, { headers }),
    );
  }
}
