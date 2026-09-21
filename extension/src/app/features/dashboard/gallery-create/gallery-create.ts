import { Component, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { GalleryService } from '../../../core/services/gallery.service';

@Component({
  selector: 'app-gallery-create',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './gallery-create.html'
})
export class GalleryCreate {
  private galleryService = inject(GalleryService);
  private router = inject(Router);

  formData = {
    clientName: '',
    clientEmail: '',
    eventDate: '',
    albumLimit: 50
  };

  isLoading = false;
  error = '';

  onSubmit() {
    this.isLoading = true;
    this.error = '';

    // Convert date string to ISO if provided
    const payload = {
      ...this.formData,
      eventDate: this.formData.eventDate ? new Date(this.formData.eventDate).toISOString() : undefined
    };

    this.galleryService.createGallery(payload as any).subscribe({
      next: () => {
        this.isLoading = false;
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.isLoading = false;
        this.error = err.error?.error || 'Failed to create gallery';
      }
    });
  }
}
