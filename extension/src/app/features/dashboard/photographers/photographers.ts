import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router } from '@angular/router';
import {
  AdminOverview,
  AdminService,
  PhotographerSummary,
} from '../../../core/services/admin.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-photographers',
  imports: [CommonModule, ReactiveFormsModule],
  templateUrl: './photographers.html',
})
export class Photographers implements OnInit {
  private adminService = inject(AdminService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  overview = signal<AdminOverview | null>(null);
  photographers = signal<PhotographerSummary[]>([]);
  isLoading = signal(true);
  isSaving = signal(false);
  error = signal('');
  successMessage = signal('');

  createForm = this.fb.group({
    fullName: ['', [Validators.required, Validators.maxLength(120)]],
    studioName: ['', [Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phoneNumber: ['', [Validators.maxLength(30)]],
    password: ['', [Validators.required, Validators.minLength(10), Validators.maxLength(128)]],
  });

  ngOnInit() {
    this.loadData();
  }

  loadData() {
    this.isLoading.set(true);
    this.error.set('');

    this.adminService.getOverview().subscribe({
      next: (overview) => this.overview.set(overview),
      error: (err) => this.handleError(err, 'Failed to load platform overview'),
    });

    this.adminService.getPhotographers().subscribe({
      next: (list) => {
        this.photographers.set(list);
        this.isLoading.set(false);
      },
      error: (err) => this.handleError(err, 'Failed to load photographers'),
    });
  }

  onSubmit() {
    this.createForm.markAllAsTouched();
    if (this.createForm.invalid || this.isSaving()) return;

    const email = (this.createForm.value.email ?? '').trim();
    const phoneNumber = (this.createForm.value.phoneNumber ?? '').trim();
    if (!email && !phoneNumber) {
      this.error.set('Please provide an email address or mobile number.');
      return;
    }

    this.isSaving.set(true);
    this.error.set('');
    this.successMessage.set('');

    this.adminService
      .createPhotographer({
        fullName: (this.createForm.value.fullName ?? '').trim(),
        studioName: (this.createForm.value.studioName ?? '').trim() || undefined,
        email: email || undefined,
        phoneNumber: phoneNumber || undefined,
        password: this.createForm.value.password ?? '',
      })
      .subscribe({
        next: (created) => {
          this.photographers.update((list) => [created, ...list]);
          this.overview.update((curr) =>
            curr ? { ...curr, photographers: curr.photographers + 1 } : curr,
          );
          this.createForm.reset({
            fullName: '',
            studioName: '',
            email: '',
            phoneNumber: '',
            password: '',
          });
          this.successMessage.set(`Photographer "${created.fullName}" created.`);
          this.isSaving.set(false);
        },
        error: (err) => {
          this.isSaving.set(false);
          this.handleError(err, 'Failed to create photographer');
        },
      });
  }

  deletePhotographer(photographer: PhotographerSummary) {
    this.error.set('');
    this.successMessage.set('');

    this.adminService.deletePhotographer(photographer.id).subscribe({
      next: () => {
        this.photographers.update((list) => list.filter((p) => p.id !== photographer.id));
        this.overview.update((curr) =>
          curr ? { ...curr, photographers: Math.max(0, curr.photographers - 1) } : curr,
        );
        this.successMessage.set('Photographer removed.');
      },
      error: (err) => this.handleError(err, 'Failed to delete photographer'),
    });
  }

  private handleError(err: unknown, fallback: string) {
    const httpErr = err as {
      status?: number;
      error?: { error?: string; details?: { message?: string }[] };
    };
    if (httpErr.status === 401) {
      this.authService.logout();
      this.router.navigate(['/login']);
      return;
    }
    this.error.set(httpErr.error?.details?.[0]?.message || httpErr.error?.error || fallback);
    this.isLoading.set(false);
  }
}
