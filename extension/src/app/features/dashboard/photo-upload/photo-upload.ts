import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { GalleryService } from '../../../core/services/gallery.service';
import { finalize } from 'rxjs/operators';

interface UploadFile {
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'success' | 'error';
  errorMsg?: string;
}

@Component({
  selector: 'app-photo-upload',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './photo-upload.html'
})
export class PhotoUpload {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private galleryService = inject(GalleryService);

  galleryId: string = '';
  files: UploadFile[] = [];
  isDragging = false;
  isUploading = false;

  ngOnInit() {
    this.galleryId = this.route.snapshot.paramMap.get('galleryId') || '';
    if (!this.galleryId) {
      this.router.navigate(['/dashboard']);
    }
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
    this.isDragging = true;
  }

  onDragLeave(event: DragEvent) {
    event.preventDefault();
    this.isDragging = false;
  }

  onDrop(event: DragEvent) {
    event.preventDefault();
    this.isDragging = false;
    
    if (event.dataTransfer?.files) {
      this.addFiles(Array.from(event.dataTransfer.files));
    }
  }

  onFileSelected(event: Event) {
    const input = event.target as HTMLInputElement;
    if (input.files) {
      this.addFiles(Array.from(input.files));
      input.value = ''; // Reset
    }
  }

  private addFiles(newFiles: File[]) {
    // Filter for images only
    const imageFiles = newFiles.filter(f => f.type.startsWith('image/'));
    
    this.files.push(...imageFiles.map(f => ({
      file: f,
      progress: 0,
      status: 'pending' as const
    })));
  }

  removeFile(index: number) {
    if (!this.isUploading) {
      this.files.splice(index, 1);
    }
  }

  async uploadAll() {
    if (this.isUploading || this.files.length === 0) return;
    
    this.isUploading = true;
    const pendingFiles = this.files.filter(f => f.status === 'pending' || f.status === 'error');

    // Sequential upload to avoid overwhelming the server/browser
    for (const item of pendingFiles) {
      item.status = 'uploading';
      // Simulate progress for UI responsiveness
      const progressInterval = setInterval(() => {
        if (item.progress < 90) item.progress += 10;
      }, 300);

      try {
        await this.galleryService.uploadPhoto(this.galleryId, item.file).toPromise();
        clearInterval(progressInterval);
        item.progress = 100;
        item.status = 'success';
      } catch (err: any) {
        clearInterval(progressInterval);
        item.status = 'error';
        item.errorMsg = err.error?.error || 'Upload failed';
      }
    }

    this.isUploading = false;
  }

  get successfulUploads() {
    return this.files.filter(f => f.status === 'success').length;
  }
}
