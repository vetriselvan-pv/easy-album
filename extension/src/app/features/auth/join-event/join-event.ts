import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService, JoinLinkInfoResponse } from '../../../core/services/auth.service';
import { CustomerService } from '../../../core/services/customer.service';

@Component({
  selector: 'app-join-event',
  imports: [CommonModule, RouterModule],
  templateUrl: './join-event.html',
})
export class JoinEvent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private customerService = inject(CustomerService);

  joinToken = signal('');
  joinInfo = signal<JoinLinkInfoResponse | null>(null);
  isLoading = signal(true);
  isJoining = signal(false);
  isLoggedIn = signal(false);
  error = signal('');
  successMessage = signal('');

  async ngOnInit() {
    const token = this.route.snapshot.paramMap.get('joinToken') || '';
    this.joinToken.set(token);

    await this.authService.ensureSessionLoaded();
    this.isLoggedIn.set(this.authService.isLoggedIn());

    if (!token) {
      this.error.set('Invalid or missing event join link.');
      this.isLoading.set(false);
      return;
    }

    this.authService.getJoinLinkInfo(token).subscribe({
      next: (info) => {
        this.joinInfo.set(info);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'This event join link is invalid or has expired.');
        this.isLoading.set(false);
      },
    });
  }

  joinEvent() {
    if (this.isJoining() || !this.joinToken()) return;

    this.isJoining.set(true);
    this.error.set('');

    this.customerService.joinEvent(this.joinToken()).subscribe({
      next: (res) => {
        this.isJoining.set(false);
        this.successMessage.set(`Joined ${res.eventName} from ${res.studioName}!`);
        setTimeout(() => {
          if (res.selectionOpen) {
            this.router.navigate(['/customer/events', res.eventId, 'photos']);
          } else {
            this.router.navigate(['/customer/events']);
          }
        }, 500);
      },
      error: (err) => {
        this.isJoining.set(false);
        if (err.status === 401) {
          this.authService.logout();
          this.isLoggedIn.set(false);
          this.goToLogin();
          return;
        }
        this.error.set(err.error?.error || 'Could not join this event.');
      },
    });
  }

  goToLogin() {
    this.router.navigate(['/login'], {
      queryParams: { redirect: `/join/${this.joinToken()}` },
    });
  }

  goToRegister() {
    this.router.navigate(['/login'], {
      queryParams: {
        mode: 'register',
        role: 'customer',
        redirect: `/join/${this.joinToken()}`,
      },
    });
  }

  switchAccount() {
    this.authService.logout();
    this.isLoggedIn.set(false);
    this.error.set('');
    this.goToLogin();
  }
}
