import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormField, email, form, maxLength, minLength, required } from '@angular/forms/signals';
import { Router, RouterModule } from '@angular/router';
import {
  AdminOverview,
  AdminService,
  PhotographerDetailsResponse,
  PhotographerSummary,
} from '../../../core/services/admin.service';
import { AuthService } from '../../../core/services/auth.service';
import {
  GalleryService,
  ShootStatus,
  getShootStatusLabel,
} from '../../../core/services/gallery.service';
import { EVENT_SERVICE_OPTIONS, EventServiceType } from '../../../core/services/event.service';
import { PhotographerFormModel } from '../../../core/model/admin.model';
import { Drawer } from '../../../shared/ui/drawer/drawer';

export type PhotographerDetailTab = 'events' | 'clients' | 'galleries';

@Component({
  selector: 'app-photographers',
  imports: [CommonModule, FormField, RouterModule, Drawer],
  templateUrl: './photographers.html',
})
export class Photographers implements OnInit {
  private adminService = inject(AdminService);
  private galleryService = inject(GalleryService);
  private authService = inject(AuthService);
  private router = inject(Router);

  overview = signal<AdminOverview | null>(null);
  photographers = signal<PhotographerSummary[]>([]);
  isLoading = signal(true);
  isDrawerOpen = signal(false);
  isSaving = signal(false);
  showPassword = signal(false);
  error = signal('');
  formError = signal('');
  successMessage = signal('');

  // Photographer details drawer state
  selectedPhotographer = signal<PhotographerSummary | null>(null);
  photographerDetails = signal<PhotographerDetailsResponse | null>(null);
  isLoadingDetails = signal(false);
  detailsError = signal('');
  activeDetailTab = signal<PhotographerDetailTab>('events');

  readonly shootStatusLabel = getShootStatusLabel;

  readonly createModel = signal<PhotographerFormModel>({
    fullName: '',
    studioName: '',
    email: '',
    phoneNumber: '',
    password: '',
  });

  readonly createForm = form(this.createModel, (p) => {
    required(p.fullName);
    maxLength(p.fullName, 120);
    maxLength(p.studioName, 120);
    email(p.email);
    maxLength(p.email, 254);
    maxLength(p.phoneNumber, 30);
    required(p.password);
    minLength(p.password, 10);
    maxLength(p.password, 128);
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

  openAddDrawer() {
    this.formError.set('');
    this.showPassword.set(false);
    this.createForm().reset({
      fullName: '',
      studioName: '',
      email: '',
      phoneNumber: '',
      password: '',
    });
    this.isDrawerOpen.set(true);
  }

  closeAddDrawer() {
    this.isDrawerOpen.set(false);
    this.formError.set('');
    this.showPassword.set(false);
  }

  togglePasswordVisibility() {
    this.showPassword.update((visible) => !visible);
  }

  onSubmit(event?: Event) {
    event?.preventDefault();
    this.createForm().markAsTouched();
    if (this.createForm().invalid() || this.isSaving()) return;

    const model = this.createModel();
    const emailValue = model.email.trim();
    const phoneNumber = model.phoneNumber.trim();
    if (!emailValue && !phoneNumber) {
      this.formError.set('Please provide an email address or mobile number.');
      return;
    }

    this.isSaving.set(true);
    this.formError.set('');
    this.error.set('');
    this.successMessage.set('');

    this.adminService
      .createPhotographer({
        fullName: model.fullName.trim(),
        studioName: model.studioName.trim() || undefined,
        email: emailValue || undefined,
        phoneNumber: phoneNumber || undefined,
        password: model.password,
      })
      .subscribe({
        next: (created) => {
          this.photographers.update((list) => [created, ...list]);
          this.overview.update((curr) =>
            curr ? { ...curr, photographers: curr.photographers + 1 } : curr,
          );
          this.isSaving.set(false);
          this.closeAddDrawer();
          this.successMessage.set(`Photographer "${created.fullName}" created.`);
          setTimeout(() => this.successMessage.set(''), 3000);
        },
        error: (err) => {
          this.isSaving.set(false);
          this.handleError(err, 'Failed to create photographer', true);
        },
      });
  }

  deletePhotographer(photographer: PhotographerSummary, event?: Event) {
    event?.stopPropagation();
    this.error.set('');
    this.successMessage.set('');

    this.adminService.deletePhotographer(photographer.id).subscribe({
      next: () => {
        this.photographers.update((list) => list.filter((p) => p.id !== photographer.id));
        this.overview.update((curr) =>
          curr ? { ...curr, photographers: Math.max(0, curr.photographers - 1) } : curr,
        );
        if (this.selectedPhotographer()?.id === photographer.id) {
          this.closeDetailsDrawer();
        }
        this.successMessage.set('Photographer removed.');
        setTimeout(() => this.successMessage.set(''), 3000);
      },
      error: (err) => this.handleError(err, 'Failed to delete photographer'),
    });
  }

  openDetailsDrawer(photographer: PhotographerSummary) {
    this.selectedPhotographer.set(photographer);
    this.photographerDetails.set(null);
    this.detailsError.set('');
    this.activeDetailTab.set('events');
    this.isLoadingDetails.set(true);

    this.adminService.getPhotographerDetails(photographer.id).subscribe({
      next: (details) => {
        this.photographerDetails.set(details);
        this.isLoadingDetails.set(false);
      },
      error: (err) => {
        const httpErr = err as { status?: number; error?: { error?: string } };
        if (httpErr.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.detailsError.set(httpErr.error?.error || 'Failed to load photographer details.');
        this.isLoadingDetails.set(false);
      },
    });
  }

  deleteGallery(gal: { id: string; title: string; photoCount: number }) {
    if (!confirm(`Delete "${gal.title}" and all its uploaded photos?`)) {
      return;
    }
    this.detailsError.set('');
    this.galleryService.deleteShoot(gal.id).subscribe({
      next: () => {
        const pgId = this.photographerDetails()?.photographer.id;
        this.photographerDetails.update((prev) =>
          prev
            ? {
                ...prev,
                photographer: {
                  ...prev.photographer,
                  shootCount: Math.max(0, prev.photographer.shootCount - 1),
                  photoCount: Math.max(0, (prev.photographer.photoCount ?? 0) - gal.photoCount),
                },
                galleries: prev.galleries.filter((g) => g.id !== gal.id),
              }
            : prev,
        );
        if (pgId) {
          this.photographers.update((list) =>
            list.map((p) =>
              p.id === pgId ? { ...p, shootCount: Math.max(0, p.shootCount - 1) } : p,
            ),
          );
        }
        this.overview.update((o) =>
          o
            ? {
                ...o,
                shoots: Math.max(0, o.shoots - 1),
                photos: Math.max(0, o.photos - gal.photoCount),
              }
            : o,
        );
        this.successMessage.set(`Gallery "${gal.title}" deleted.`);
        setTimeout(() => this.successMessage.set(''), 3000);
      },
      error: (err) => {
        const httpErr = err as { status?: number; error?: { error?: string } };
        if (httpErr.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.detailsError.set(httpErr.error?.error || 'Failed to delete gallery.');
      },
    });
  }

  closeDetailsDrawer() {
    this.selectedPhotographer.set(null);
    this.photographerDetails.set(null);
    this.detailsError.set('');
    this.isLoadingDetails.set(false);
  }

  serviceLabel(service: EventServiceType): string {
    return EVENT_SERVICE_OPTIONS.find((opt) => opt.value === service)?.label ?? service;
  }

  galleryBadgeClass(status: ShootStatus): string {
    switch (status) {
      case 'PAID':
      case 'HANDOVER_TO_CLIENT':
      case 'APPROVED':
        return 'ea-badge ea-badge--success';
      case 'SELECTION_OPEN':
      case 'SELECTION_SUBMITTED':
      case 'ALBUM_PROOF_READY':
      case 'ALBUM_HARDCOPY_READY':
        return 'ea-badge ea-badge--primary';
      default:
        return 'ea-badge ea-badge--neutral';
    }
  }

  private handleError(err: unknown, fallback: string, targetForm = false) {
    const httpErr = err as {
      status?: number;
      error?: { error?: string; details?: { message?: string }[] };
    };
    if (httpErr.status === 401) {
      this.authService.logout();
      this.router.navigate(['/login']);
      return;
    }
    const message = httpErr.error?.details?.[0]?.message || httpErr.error?.error || fallback;
    if (targetForm) {
      this.formError.set(message);
    } else {
      this.error.set(message);
    }
    this.isLoading.set(false);
  }
}
