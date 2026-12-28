import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import {
  GalleryService,
  POST_SELECTION_STATUS_OPTIONS,
  Shoot,
  ShootStatus,
  getNextShootAction,
  getShootStatusLabel,
  isSelectionCompletedStatus,
} from '../../../core/services/gallery.service';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';
import { EventService, PhotoEvent } from '../../../core/services/event.service';
import { PaymentService, PaymentSummary } from '../../../core/services/payment.service';
import { GalleryFormDrawer } from './gallery-form-drawer/gallery-form-drawer';
import { SelectedFilesModal } from '../selected-files-modal/selected-files-modal';
import { GalleryFormSubmitPayload } from '../../../core/model/gallery.model';

@Component({
  selector: 'app-gallery-list',
  imports: [CommonModule, FormsModule, RouterModule, GalleryFormDrawer, SelectedFilesModal],
  templateUrl: './gallery-list.html',
})
export class GalleryList implements OnInit {
  private galleryService = inject(GalleryService);
  private clientService = inject(ClientService);
  private eventService = inject(EventService);
  private paymentService = inject(PaymentService);
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly postSelectionOptions = POST_SELECTION_STATUS_OPTIONS;
  readonly statusLabel = getShootStatusLabel;
  readonly nextAction = getNextShootAction;
  readonly isSelectionCompleted = isSelectionCompletedStatus;
  readonly isSuperAdmin = this.authService.isSuperAdmin();

  selectedFilesShoot = signal<Shoot | null>(null);

  galleries = signal<Shoot[]>([]);
  clients = signal<Client[]>([]);
  allEvents = signal<PhotoEvent[]>([]);
  selectedClient = signal('');
  selectedStatus = signal('');

  isDrawerOpen = signal(false);
  isLoadingMasters = signal(false);
  isSavingGallery = signal(false);
  formError = signal('');

  // Payment verification modal state when transitioning a gallery to Payment Done (PAID).
  paymentModalShoot = signal<Shoot | null>(null);
  isLoadingPaymentCheck = signal(false);
  isUpdatingPaymentStatus = signal(false);
  paymentSummary = signal<PaymentSummary | null>(null);
  paymentCheckError = signal('');
  paymentVerifiedManually = signal(false);

  readonly canConfirmPaymentDone = computed(() => {
    if (this.isLoadingPaymentCheck() || this.isUpdatingPaymentStatus()) return false;
    const summary = this.paymentSummary();
    if (!summary) {
      return this.paymentVerifiedManually();
    }
    if (summary.pendingAmount > 0) return false;
    if (summary.feeAmount === 0) return this.paymentVerifiedManually();
    return true;
  });

  isLoading = signal(true);
  error = signal('');
  copiedMessage = signal('');

  readonly clientNames = computed(() =>
    Array.from(
      new Set(
        this.galleries()
          .map((g) => g.clientName?.trim())
          .filter((name): name is string => Boolean(name)),
      ),
    ).sort((a, b) => a.localeCompare(b)),
  );

  readonly filteredGalleries = computed(() => {
    const client = this.selectedClient();
    const status = this.selectedStatus();
    return this.galleries().filter((g) => {
      if (client && g.clientName !== client) return false;
      if (status && g.status !== status) return false;
      return true;
    });
  });

  private readonly baseUrl = 'http://localhost:4200/#/client/';

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }
    this.fetchGalleries();
  }

  fetchGalleries() {
    this.isLoading.set(true);
    this.error.set('');
    this.galleryService.getShoots().subscribe({
      next: (data) => {
        this.galleries.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
        }
        this.error.set(err.error?.error || 'Failed to load shoots');
        this.isLoading.set(false);
      },
    });
  }

  openCreateDrawer() {
    this.formError.set('');
    this.isDrawerOpen.set(true);
    this.loadMasters();
  }

  closeDrawer() {
    this.isDrawerOpen.set(false);
    this.formError.set('');
  }

  private loadMasters() {
    this.isLoadingMasters.set(true);
    this.clientService.getClients().subscribe({
      next: (clients) => {
        this.clients.set(clients);
        this.eventService.getEvents().subscribe({
          next: (events) => {
            this.allEvents.set(events);
            this.isLoadingMasters.set(false);
          },
          error: (err) => {
            if (err.status === 401) {
              this.authService.logout();
              this.router.navigate(['/login']);
              return;
            }
            this.formError.set(err.error?.error || 'Failed to load events');
            this.isLoadingMasters.set(false);
          },
        });
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.formError.set(err.error?.error || 'Failed to load clients');
        this.isLoadingMasters.set(false);
      },
    });
  }

  handleCreateGallery(payload: GalleryFormSubmitPayload) {
    this.isSavingGallery.set(true);
    this.formError.set('');

    this.galleryService.createShoot(payload).subscribe({
      next: (created) => {
        this.galleries.update((list) => [created, ...list]);
        this.isSavingGallery.set(false);
        this.closeDrawer();
        this.copiedMessage.set(`Gallery "${created.title}" created.`);
        setTimeout(() => this.copiedMessage.set(''), 3000);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        const detail = err.error?.details?.[0]?.message;
        this.formError.set(detail || err.error?.error || 'Failed to create gallery');
        this.isSavingGallery.set(false);
      },
    });
  }

  publishShoot(shoot: Shoot) {
    this.changeStatus(shoot, 'SELECTION_OPEN');
  }

  onStatusSelectChange(shoot: Shoot, event: Event) {
    const selectEl = event.target as HTMLSelectElement;
    const status = selectEl.value as ShootStatus;
    if (!status || status === shoot.status) return;
    if (status === 'PAID') {
      // Snap back until payment check is confirmed.
      selectEl.value = shoot.status;
    }
    this.changeStatus(shoot, status);
  }

  changeStatus(shoot: Shoot, status: ShootStatus) {
    if (status === 'PAID') {
      this.openPaymentCheckModal(shoot);
      return;
    }

    this.error.set('');
    this.galleryService.updateShootStatus(shoot.id, status).subscribe({
      next: () => {
        this.updateLocalStatus(shoot.id, status);
        this.copiedMessage.set(`Status updated to ${getShootStatusLabel(status)}.`);
        setTimeout(() => this.copiedMessage.set(''), 2500);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(err.error?.error || `Failed to update status to ${getShootStatusLabel(status)}`);
      },
    });
  }

  openPaymentCheckModal(shoot: Shoot) {
    this.paymentModalShoot.set(shoot);
    this.paymentSummary.set(null);
    this.paymentCheckError.set('');
    this.paymentVerifiedManually.set(false);

    if (!shoot.eventId) {
      this.isLoadingPaymentCheck.set(false);
      return;
    }

    this.isLoadingPaymentCheck.set(true);
    this.paymentService.getEventPayments(shoot.eventId).subscribe({
      next: (res) => {
        this.paymentSummary.set(res.summary);
        this.isLoadingPaymentCheck.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.paymentCheckError.set(
          err.error?.error || 'Could not load event payment details. Please check Payments before confirming.',
        );
        this.isLoadingPaymentCheck.set(false);
      },
    });
  }

  closePaymentCheckModal() {
    this.paymentModalShoot.set(null);
    this.paymentSummary.set(null);
    this.paymentCheckError.set('');
    this.paymentVerifiedManually.set(false);
  }

  openSelectedFilesModal(shoot: Shoot) {
    this.selectedFilesShoot.set(shoot);
  }

  closeSelectedFilesModal() {
    this.selectedFilesShoot.set(null);
  }

  confirmPaymentDone() {
    const shoot = this.paymentModalShoot();
    if (!shoot || !this.canConfirmPaymentDone()) return;

    this.isUpdatingPaymentStatus.set(true);
    this.paymentCheckError.set('');
    this.galleryService.updateShootStatus(shoot.id, 'PAID').subscribe({
      next: () => {
        this.updateLocalStatus(shoot.id, 'PAID');
        this.isUpdatingPaymentStatus.set(false);
        this.closePaymentCheckModal();
        this.copiedMessage.set(`"${shoot.title}" marked as Payment Done.`);
        setTimeout(() => this.copiedMessage.set(''), 3000);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        if (err.error?.paymentSummary) {
          const ps = err.error.paymentSummary;
          this.paymentSummary.set({
            feeAmount: ps.feeAmount,
            totalPaid: ps.totalPaid,
            pendingAmount: ps.pendingAmount,
            overpaidAmount: Math.max(0, ps.totalPaid - ps.feeAmount),
            paymentCount: ps.paymentCount,
            isFullyPaid: ps.feeAmount > 0 && ps.pendingAmount === 0,
          });
        }
        this.paymentCheckError.set(err.error?.error || 'Failed to mark gallery as Payment Done');
        this.isUpdatingPaymentStatus.set(false);
      },
    });
  }

  private updateLocalStatus(shootId: string, status: ShootStatus) {
    this.galleries.update((list) =>
      list.map((item) => (item.id === shootId ? { ...item, status } : item)),
    );
  }

  copyLink(shareToken?: string) {
    if (!shareToken) {
      this.error.set('Share token is unavailable for this shoot.');
      return;
    }
    const url = `${this.baseUrl}${shareToken}`;
    navigator.clipboard?.writeText(url).then(() => {
      this.copiedMessage.set('Share link copied to clipboard.');
      setTimeout(() => this.copiedMessage.set(''), 2500);
    });
  }

  statusBadgeClass(status: ShootStatus): string {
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

  deleteGallery(shoot: Shoot) {
    if (!this.isSuperAdmin) {
      this.error.set('Only super admin can delete galleries.');
      return;
    }
    if (!confirm(`Delete "${shoot.title}" and all its uploaded photos?`)) {
      return;
    }
    this.error.set('');
    this.galleryService.deleteShoot(shoot.id).subscribe({
      next: () => {
        this.galleries.update((list) => list.filter((g) => g.id !== shoot.id));
        this.copiedMessage.set(`Gallery "${shoot.title}" deleted.`);
        setTimeout(() => this.copiedMessage.set(''), 3000);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(err.error?.error || 'Failed to delete gallery');
      },
    });
  }

  logout() {
    this.authService.logout();
    this.router.navigate(['/login']);
  }
}
