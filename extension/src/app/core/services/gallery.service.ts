import { Injectable } from '@angular/core';
import { ApiService } from './api.service';
import { Observable } from 'rxjs';

export interface Gallery {
  _id: string;
  clientName: string;
  clientEmail: string;
  albumLimit: number;
  accessToken: string;
  isSubmitted: boolean;
  eventDate?: string;
  createdAt: string;
}

export interface Photo {
  _id: string;
  galleryId: string;
  thumbnailKey: string;
  previewKey: string;
  originalKey: string;
  fileName: string;
}

@Injectable({
  providedIn: 'root'
})
export class GalleryService {
  constructor(private api: ApiService) {}

  // Photographer endpoints
  createGallery(data: { clientName: string; clientEmail: string; albumLimit: number }): Observable<Gallery> {
    return this.api.post<Gallery>('/galleries', data);
  }

  getGalleries(): Observable<Gallery[]> {
    return this.api.get<Gallery[]>('/galleries');
  }

  uploadPhoto(galleryId: string, file: File): Observable<Photo> {
    const formData = new FormData();
    formData.append('galleryId', galleryId);
    formData.append('file', file);
    
    // Fastify multipart requires no specific content-type header from client, browser sets it automatically with boundary
    // We let HttpClient handle it by NOT passing custom headers (so ApiService uses default getHeaders without forcing content-type)
    return this.api.post<Photo>('/photos/upload', formData);
  }

  // Client endpoints
  getGalleryByToken(token: string): Observable<{ gallery: Gallery; photos: Photo[] }> {
    return this.api.get<{ gallery: Gallery; photos: Photo[] }>(`/galleries/token/${token}`);
  }

  getWishlist(galleryId: string): Observable<{ galleryId: string; photoIds: string[] }> {
    return this.api.get<{ galleryId: string; photoIds: string[] }>(`/wishlist/${galleryId}`);
  }

  updateWishlist(galleryId: string, photoIds: string[]): Observable<any> {
    return this.api.put<any>(`/wishlist/${galleryId}`, { photoIds });
  }

  submitWishlist(galleryId: string): Observable<any> {
    return this.api.post<any>(`/wishlist/${galleryId}/submit`, {});
  }
}
