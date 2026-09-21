import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { GalleryService } from '../../../core/services/gallery.service';

@Component({
  selector: 'app-gallery-create',
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './gallery-create.html'
})
export class GalleryCreate {
  private galleryService = inject(GalleryService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  createForm = this.fb.group({
    clientName: ['', Validators.required],
    clientEmail: [''],
    eventDate: [''],
    albumLimit: [50, [Validators.required, Validators.min(1)]]
  });

  isLoading = signal(false);
  error = signal('');

  onSubmit() {
    if (this.createForm.invalid) return;

    this.isLoading.set(true);
    this.error.set('');

    const formValue = this.createForm.value;

    // Convert date string to ISO if provided
    const payload = {
      ...formValue,
      eventDate: formValue.eventDate ? new Date(formValue.eventDate).toISOString() : undefined
    };

    this.galleryService.createGallery(payload as any).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.router.navigate(['/dashboard']);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.error.set(err.error?.error || 'Failed to create gallery');
      }
    });
  }
}
