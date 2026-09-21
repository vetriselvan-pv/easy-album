import { Component, inject, signal, computed, OnInit } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { GalleryService } from '../../../core/services/gallery.service';

interface UploadFile {
  file: File;
  progress: number;
  status: 'pending' | 'uploading' | 'success' | 'error';
  errorMsg?: string;
}

@Component({
  selector: 'app-photo-upload',
  imports: [CommonModule, RouterModule],
  templateUrl: './photo-upload.html'
})
export class PhotoUpload implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private galleryService = inject(GalleryService);

  galleryId = signal<string>('');
  files = signal<UploadFile[]>([]);
  isDragging = signal(false);
  isUploading = signal(false);

  successfulUploads = computed(() => this.files().filter(f => f.status === 'success').length);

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
      input.value = ''; // Reset
    }
  }

  private addFiles(newFiles: File[]) {
    // Filter for images only
    const imageFiles = newFiles.filter(f => f.type.startsWith('image/'));
    
    const newUploads: UploadFile[] = imageFiles.map(f => ({
      file: f,
      progress: 0,
      status: 'pending' as const
    }));
    
    this.files.update(current => [...current, ...newUploads]);
  }

  removeFile(index: number) {
    if (!this.isUploading()) {
      this.files.update(current => {
        const updated = [...current];
        updated.splice(index, 1);
        return updated;
      });
    }
  }

  async uploadAll() {
    if (this.isUploading() || this.files().length === 0) return;
    
    this.isUploading.set(true);
    let currentFiles = [...this.files()];
    const pendingFiles = currentFiles.filter(f => f.status === 'pending' || f.status === 'error');

    // Sequential upload to avoid overwhelming the server/browser
    for (const item of pendingFiles) {
      item.status = 'uploading';
      this.files.set([...currentFiles]);
      
      const progressInterval = setInterval(() => {
        if (item.progress < 90) item.progress += 10;
        this.files.set([...currentFiles]);
      }, 300);

      try {
        await this.galleryService.uploadPhoto(this.galleryId(), item.file).toPromise();
        clearInterval(progressInterval);
        item.progress = 100;
        item.status = 'success';
      } catch (err: any) {
        clearInterval(progressInterval);
        item.status = 'error';
        item.errorMsg = err.error?.error || 'Upload failed';
      }
      this.files.set([...currentFiles]);
    }

    this.isUploading.set(false);
  }
}
