import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormField, form, maxLength, minLength, required } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import {
  JoinLinkInfoResponse,
  LoginJoinFormModel,
  SetPasswordFormModel,
} from '../../../core/model/auth.model';
import { CustomerService } from '../../../core/services/customer.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-join-event',
  imports: [CommonModule, FormField, RouterModule],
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

  readonly setPasswordModel = signal<SetPasswordFormModel>({
    fullName: '',
    defaultPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  readonly setPasswordForm = form(this.setPasswordModel, (p) => {
    maxLength(p.fullName, 120);
    required(p.defaultPassword);
    maxLength(p.defaultPassword, 128);
    required(p.newPassword);
    minLength(p.newPassword, 12);
    maxLength(p.newPassword, 128);
    required(p.confirmPassword);
    maxLength(p.confirmPassword, 128);
  });

  readonly loginJoinModel = signal<LoginJoinFormModel>({
    identifier: '',
    password: '',
  });
  readonly loginJoinForm = form(this.loginJoinModel, (p) => {
    required(p.identifier);
    maxLength(p.identifier, 254);
    required(p.password);
    maxLength(p.password, 128);
  });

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
        if (info.clientName) {
          this.setPasswordModel.update((curr) => ({ ...curr, fullName: info.clientName! }));
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'This event join link is invalid or has expired.');
        this.isLoading.set(false);
      },
    });
  }

  hasNewPasswordMinError(): boolean {
    return this.setPasswordForm.newPassword().errors().some((e) => e.kind === 'minLength');
  }

  submitSetPassword(event?: Event) {
    event?.preventDefault();
    this.setPasswordForm().markAsTouched();
    if (this.setPasswordForm().invalid() || this.isJoining() || !this.joinToken()) return;

    const { fullName, defaultPassword, newPassword, confirmPassword } = this.setPasswordModel();
    if (newPassword !== confirmPassword) {
      this.error.set('New password and confirmation do not match.');
      return;
    }

    this.isJoining.set(true);
    this.error.set('');

    this.authService
      .setPasswordFromJoin(this.joinToken(), defaultPassword, newPassword, fullName || undefined)
      .subscribe({
        next: (res) => {
          this.isJoining.set(false);
          this.isLoggedIn.set(true);
          this.successMessage.set(`Joined ${res.eventName || 'event'} from ${res.studioName || 'studio'}!`);
          setTimeout(() => {
            if (res.selectionOpen && res.eventId) {
              this.router.navigate(['/customer/events', res.eventId, 'photos']);
            } else {
              this.router.navigate(['/customer/events']);
            }
          }, 500);
        },
        error: (err) => {
          this.isJoining.set(false);
          const detail = err.error?.details?.[0]?.message;
          this.error.set(detail || err.error?.error || 'Could not update password.');
        },
      });
  }

  signInAndJoin(event?: Event) {
    event?.preventDefault();
    this.loginJoinForm().markAsTouched();
    if (this.loginJoinForm().invalid() || this.isJoining() || !this.joinToken()) return;

    this.isJoining.set(true);
    this.error.set('');

    const { identifier, password } = this.loginJoinModel();

    this.authService.login({ identifier: identifier.trim(), password }).subscribe({
      next: () => {
        this.isLoggedIn.set(true);
        this.isJoining.set(false);
        this.joinEvent();
      },
      error: (err) => {
        this.isJoining.set(false);
        this.error.set(err.error?.error || 'Invalid login credentials.');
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
          return;
        }
        this.error.set(err.error?.error || 'Could not join this event.');
      },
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
  }
}
