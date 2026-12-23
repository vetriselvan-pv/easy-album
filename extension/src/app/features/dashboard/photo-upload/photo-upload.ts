import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { firstValueFrom } from 'rxjs';
import { AuthService } from '../../../core/services/auth.service';
import {
  ALLOWED_IMAGE_TYPES,
  GalleryService,
  MAX_PRESIGN_BATCH_SIZE,
  MAX_UPLOAD_FILE_SIZE,
} from '../../../core/services/gallery.service';

export type UploadItemStatus =
  | 'pending'
  | 'authorizing'
  | 'uploading'
  | 'confirming'
  | 'success'
  | 'error';

interface UploadFile {
  id: string;
  file: File;
  progress: number;
  status: UploadItemStatus;
  errorMsg?: string;
}

@Component({
  selector: 'app-photo-upload',
  imports: [CommonModule, RouterModule],
  templateUrl: './photo-upload.html',
})
export class PhotoUpload implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private galleryService = inject(GalleryService);
  private authService = inject(AuthService);
  private nextId = 1;

  galleryId = signal<string>('');
  files = signal<UploadFile[]>([]);
  isDragging = signal(false);
  isUploading = signal(false);
  batchError = signal('');

  successfulUploads = computed(() => this.files().filter((f) => f.status === 'success').length);

  ngOnInit() {
    const id = this.route.snapshot.paramMap.get('galleryId') || '';
    this.galleryId.set(id);
    if (!id) {
      this.router.navigate(['/dashboard']);
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.isDragging.set(true);
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    this.isDragging.set(false);
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.isDragging.set(false);

    if (event.dataTransfer?.files) {
      this.addFiles(Array.from(event.dataTransfer.files));
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files) {
      this.addFiles(Array.from(input.files));
      input.value = '';
    }
  }

  private addFiles(newFiles: File[]) {
    this.batchError.set('');
    const newUploads: UploadFile[] = newFiles.map((file) => {
      const id = `upload-${this.nextId++}`;
      if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
        return {
          id,
          file,
          progress: 0,
          status: 'error' as const,
          errorMsg: 'Unsupported image type (use JPEG, PNG, WEBP, HEIC, HEIF, or TIFF)',
        };
      }
      if (file.size <= 0 || file.size > MAX_UPLOAD_FILE_SIZE) {
        return {
          id,
          file,
          progress: 0,
          status: 'error' as const,
          errorMsg: 'File must be between 1 byte and 50 MiB',
        };
      }
      return {
        id,
        file,
        progress: 0,
        status: 'pending' as const,
      };
    });

    this.files.update((current) => [...current, ...newUploads]);
  }

  removeFile(index: number) {
    if (!this.isUploading()) {
      this.files.update((current) => current.filter((_, i) => i !== index));
    }
  }

  statusLabel(status: UploadItemStatus): string {
    switch (status) {
      case 'authorizing':
        return 'Requesting upload access...';
      case 'uploading':
        return 'Uploading to Cloudflare R2...';
      case 'confirming':
        return 'Confirming upload...';
      case 'success':
        return 'Uploaded';
      case 'error':
        return 'Failed';
      default:
        return 'Pending';
    }
  }

  private patchFile(id: string, patch: Partial<UploadFile>) {
    this.files.update((current) =>
      current.map((item) => (item.id === id ? { ...item, ...patch } : item)),
    );
  }

  async uploadAll() {
    if (this.isUploading() || this.files().length === 0) return;

    const retryable = this.files().filter(
      (f) =>
        (f.status === 'pending' || f.status === 'error') &&
        ALLOWED_IMAGE_TYPES.has(f.file.type) &&
        f.file.size > 0 &&
        f.file.size <= MAX_UPLOAD_FILE_SIZE,
    );
    if (retryable.length === 0) return;

    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      const msg = 'Your session is missing or expired. Please sign in again.';
      this.batchError.set(msg);
      this.authService.logout();
      this.router.navigate(['/login']);
      return;
    }

    this.isUploading.set(true);
    this.batchError.set('');

    try {
      for (let offset = 0; offset < retryable.length; offset += MAX_PRESIGN_BATCH_SIZE) {
        const batch = retryable.slice(offset, offset + MAX_PRESIGN_BATCH_SIZE);

        for (const item of batch) {
          this.patchFile(item.id, { status: 'authorizing', progress: 0, errorMsg: undefined });
        }

        // Step 1: Request presigned Cloudflare R2 upload URLs from our API.
        let uploads;
        try {
          const response = await firstValueFrom(
            this.galleryService.requestUploadAccess(
              this.galleryId(),
              batch.map((item) => ({
                fileName: item.file.name,
                contentType: item.file.type,
                size: item.file.size,
              })),
            ),
          );
          uploads = response.uploads;
        } catch (err: unknown) {
          const msg = this.extractError(err, 'Failed to get Cloudflare upload access');
          this.batchError.set(msg);
          for (const item of batch) {
            this.patchFile(item.id, { status: 'error', progress: 0, errorMsg: msg });
          }
          if (this.isBackendUnauthorized(err)) {
            this.authService.logout();
            this.router.navigate(['/login']);
            return;
          }
          continue;
        }

        // Steps 2 & 3: Upload directly to Cloudflare R2, then confirm with our API.
        for (let i = 0; i < batch.length; i++) {
          const item = batch[i];
          const presigned = uploads[i];
          if (!presigned) {
            this.patchFile(item.id, {
              status: 'error',
              progress: 0,
              errorMsg: 'Missing presigned upload URL',
            });
            continue;
          }

          try {
            this.patchFile(item.id, { status: 'uploading', progress: 0 });
            await firstValueFrom(
              this.galleryService.uploadToPresignedUrl(presigned, item.file, (percent) => {
                // Reserve final 5% for the confirm API call.
                this.patchFile(item.id, { progress: Math.min(95, Math.round(percent * 0.95)) });
              }),
            );
          } catch (err: unknown) {
            this.patchFile(item.id, {
              status: 'error',
              errorMsg: this.extractR2Error(err, 'Cloudflare R2 upload failed'),
            });
            continue;
          }

          try {
            this.patchFile(item.id, { status: 'confirming', progress: 95 });
            await firstValueFrom(
              this.galleryService.confirmUpload(this.galleryId(), presigned.photoId),
            );
            this.patchFile(item.id, { status: 'success', progress: 100 });
          } catch (err: unknown) {
            const msg = this.extractError(err, 'Failed to confirm upload');
            this.patchFile(item.id, { status: 'error', errorMsg: msg });
            if (this.isBackendUnauthorized(err)) {
              this.batchError.set(msg);
              this.authService.logout();
              this.router.navigate(['/login']);
              return;
            }
          }
        }
      }
    } finally {
      this.isUploading.set(false);
    }
  }

  private isBackendUnauthorized(err: unknown): boolean {
    return (err as { status?: number })?.status === 401;
  }

  private extractError(err: unknown, fallback: string): string {
    const httpErr = err as {
      status?: number;
      error?: {
        error?: string;
        message?: string;
        details?: { message?: string }[];
      };
    };
    const detail = httpErr?.error?.details?.[0]?.message;
    if (detail) return detail;
    if (httpErr?.error?.message) return httpErr.error.message;
    if (httpErr?.error?.error) return httpErr.error.error;
    if (httpErr?.status === 401) {
      return 'Unauthorized token. Please sign in again.';
    }
    return fallback;
  }

  private extractR2Error(err: unknown, fallback: string): string {
    const httpErr = err as { status?: number; error?: unknown };
    if (typeof httpErr?.error === 'string' && httpErr.error.includes('<Code>')) {
      const code = httpErr.error.match(/<Code>([^<]+)<\/Code>/)?.[1];
      const message = httpErr.error.match(/<Message>([^<]+)<\/Message>/)?.[1];
      if (code && message) return `R2 ${code}: ${message}`;
      if (code) return `R2 ${code}`;
    }
    if (httpErr?.status === 401 || httpErr?.status === 403) {
      return `Cloudflare R2 rejected the upload (${httpErr.status}). Check R2 credentials and bucket CORS.`;
    }
    return fallback;
  }
}
