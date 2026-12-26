import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  CustomerEventStatus,
  CustomerEventSummary,
  CustomerService,
} from '../../../core/services/customer.service';
import { EVENT_SERVICE_OPTIONS, EventServiceType } from '../../../core/services/event.service';

@Component({
  selector: 'app-customer-events',
  imports: [CommonModule, FormsModule, RouterModule],
  templateUrl: './customer-events.html',
})
export class CustomerEvents implements OnInit {
  private customerService = inject(CustomerService);
  private authService = inject(AuthService);
  private router = inject(Router);

  events = signal<CustomerEventSummary[]>([]);
  isLoading = signal(true);
  error = signal('');

  // Merge another photographer's gallery into this customer login using an invite link/token.
  showLinkForm = signal(false);
  inviteInput = signal('');
  isLinking = signal(false);
  linkMessage = signal('');
  linkError = signal('');

  ngOnInit() {
    this.loadEvents();
  }

  loadEvents() {
    this.isLoading.set(true);
    this.error.set('');
    this.customerService.getMyEvents().subscribe({
      next: (data) => {
        this.events.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(err.error?.error || 'Failed to load open galleries');
        this.isLoading.set(false);
      },
    });
  }

  toggleLinkForm() {
    this.showLinkForm.update((open) => !open);
    this.linkError.set('');
    this.linkMessage.set('');
  }

  linkAnotherStudio() {
    const raw = this.inviteInput().trim();
    if (!raw || this.isLinking()) return;

    // Accept a full event join URL (/#/join/<token>), client invite URL (/#/invite/<token>), or raw token.
    const joinMatch = raw.match(/\/join\/([^/?#]+)/);
    const inviteMatch = raw.match(/\/invite\/([^/?#]+)/);
    const isJoinLink = Boolean(joinMatch);
    const token = joinMatch?.[1] ?? inviteMatch?.[1] ?? raw;

    this.isLinking.set(true);
    this.linkError.set('');
    this.linkMessage.set('');

    if (isJoinLink) {
      this.customerService.joinEvent(token).subscribe({
        next: (res) => {
          this.isLinking.set(false);
          this.inviteInput.set('');
          this.linkMessage.set(`Joined ${res.eventName} from ${res.studioName}.`);
          this.showLinkForm.set(false);
          this.loadEvents();
        },
        error: (err) => {
          this.isLinking.set(false);
          this.linkError.set(err.error?.error || 'Invalid or expired event join link.');
        },
      });
      return;
    }

    this.customerService.linkInvite(token).subscribe({
      next: (res) => {
        this.isLinking.set(false);
        this.inviteInput.set('');
        this.linkMessage.set(`Linked galleries from ${res.studioName}.`);
        this.showLinkForm.set(false);
        this.loadEvents();
      },
      error: (err) => {
        this.isLinking.set(false);
        this.linkError.set(err.error?.error || 'Invalid or expired invite link.');
      },
    });
  }

  serviceLabel(service: EventServiceType): string {
    return EVENT_SERVICE_OPTIONS.find((item) => item.value === service)?.label ?? service;
  }

  statusLabel(status: CustomerEventStatus): string {
    switch (status) {
      case 'SELECTION_OPEN':
        return 'Open';
      case 'SELECTION_SUBMITTED':
        return 'Submitted';
      case 'ALBUM_PROOF_READY':
        return 'Album Proof Ready';
      case 'ALBUM_HARDCOPY_READY':
        return 'Album Hardcopy Ready';
      case 'HANDOVER_TO_CLIENT':
        return 'Handover to Client';
      case 'APPROVED':
        return 'Approved';
      case 'PAID':
        return 'Payment Done';
      case 'DRAFT':
        return 'Draft';
      default:
        return 'Upcoming';
    }
  }

  statusBadgeClass(status: CustomerEventStatus): string {
    switch (status) {
      case 'SELECTION_OPEN':
      case 'ALBUM_PROOF_READY':
      case 'ALBUM_HARDCOPY_READY':
        return 'ea-badge ea-badge--primary ea-badge--dot';
      case 'PAID':
      case 'HANDOVER_TO_CLIENT':
      case 'APPROVED':
      case 'SELECTION_SUBMITTED':
        return 'ea-badge ea-badge--success ea-badge--dot';
      default:
        return 'ea-badge ea-badge--neutral';
    }
  }
}
