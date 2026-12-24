import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormField, form, maxLength, minLength, required } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  ActivateInviteFormModel,
  InviteInfoResponse,
  LoginJoinFormModel,
  SetPasswordFormModel,
} from '../../../core/model/auth.model';
import { CustomerService } from '../../../core/services/customer.service';

@Component({
  selector: 'app-accept-invite',
  imports: [CommonModule, FormField, RouterModule],
  templateUrl: './accept-invite.html',
})
export class AcceptInvite implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private authService = inject(AuthService);
  private customerService = inject(CustomerService);

  inviteToken = signal('');
  inviteInfo = signal<InviteInfoResponse | null>(null);
  isLoading = signal(true);
  isSubmitting = signal(false);
  isLoggedIn = signal(false);
  error = signal('');
  linkedMessage = signal('');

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

  readonly activateModel = signal<ActivateInviteFormModel>({
    fullName: '',
    password: '',
  });
  readonly activateForm = form(this.activateModel, (p) => {
    maxLength(p.fullName, 120);
    required(p.password);
    minLength(p.password, 12);
    maxLength(p.password, 128);
  });

  async ngOnInit() {
    const token = this.route.snapshot.paramMap.get('inviteToken') || '';
    this.inviteToken.set(token);

    await this.authService.ensureSessionLoaded();
    this.isLoggedIn.set(this.authService.isLoggedIn());

    if (!token) {
      this.error.set('Invalid or missing invite link.');
      this.isLoading.set(false);
      return;
    }

    this.authService.getInviteInfo(token).subscribe({
      next: (info) => {
        this.inviteInfo.set(info);
        this.setPasswordModel.update((curr) => ({ ...curr, fullName: info.clientName }));
        this.activateModel.update((curr) => ({ ...curr, fullName: info.clientName }));
        this.loginJoinModel.update((curr) => ({
          ...curr,
          identifier: info.phoneNumber || info.email || '',
        }));
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'Invite link is invalid or has expired.');
        this.isLoading.set(false);
      },
    });
  }

  hasNewPasswordMinError(): boolean {
    return this.setPasswordForm.newPassword().errors().some((e) => e.kind === 'minLength');
  }

  hasActivatePasswordMinError(): boolean {
    return this.activateForm.password().errors().some((e) => e.kind === 'minLength');
  }

  submitSetPassword(event?: Event) {
    event?.preventDefault();
    this.setPasswordForm().markAsTouched();
    if (this.setPasswordForm().invalid() || this.isSubmitting()) return;

    const { fullName, defaultPassword, newPassword, confirmPassword } = this.setPasswordModel();
    if (newPassword !== confirmPassword) {
      this.error.set('New password and confirmation do not match.');
      return;
    }

    this.isSubmitting.set(true);
    this.error.set('');

    this.authService
      .setPasswordFromInvite(this.inviteToken(), defaultPassword, newPassword, fullName || undefined)
      .subscribe({
        next: (res) => {
          this.isSubmitting.set(false);
          this.isLoggedIn.set(true);
          this.linkedMessage.set('Password updated! Opening your gallery...');
          setTimeout(() => this.navigateToGallery(res.eventId, res.selectionOpen), 500);
        },
        error: (err) => {
          this.isSubmitting.set(false);
          const detail = err.error?.details?.[0]?.message;
          this.error.set(detail || err.error?.error || 'Could not update password.');
        },
      });
  }

  signInAndJoin(event?: Event) {
    event?.preventDefault();
    this.loginJoinForm().markAsTouched();
    if (this.loginJoinForm().invalid() || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.error.set('');

    const { identifier, password } = this.loginJoinModel();

    this.authService.login({ identifier: identifier.trim(), password }).subscribe({
      next: () => {
        this.isLoggedIn.set(true);
        this.completeLinkInvite();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.error.set(err.error?.error || 'Invalid login credentials.');
      },
    });
  }

  activateAccount(event?: Event) {
    event?.preventDefault();
    this.activateForm().markAsTouched();
    if (this.activateForm().invalid() || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.error.set('');

    const { fullName, password } = this.activateModel();

    this.authService.acceptInvite(this.inviteToken(), password, fullName || undefined).subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.router.navigate(['/customer/events']);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        if (err.error?.existingAccount) {
          const current = this.inviteInfo();
          if (current) {
            this.inviteInfo.set({ ...current, existingAccount: true });
          }
        }
        const detail = err.error?.details?.[0]?.message;
        this.error.set(detail || err.error?.error || 'Could not activate invite.');
      },
    });
  }

  linkToCurrentAccount() {
    if (this.isSubmitting()) return;
    this.isSubmitting.set(true);
    this.error.set('');
    this.completeLinkInvite();
  }

  switchAccount() {
    this.authService.logout();
    this.isLoggedIn.set(false);
    this.error.set('');
  }

  private completeLinkInvite() {
    this.customerService.linkInvite(this.inviteToken()).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.linkedMessage.set(`Joined ${res.studioName}! Redirecting...`);
        setTimeout(() => this.navigateToGallery(res.eventId, res.selectionOpen), 500);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.error.set(err.error?.error || 'Failed to link this gallery to your account.');
      },
    });
  }

  private navigateToGallery(eventId?: string, selectionOpen?: boolean) {
    if (eventId && selectionOpen) {
      this.router.navigate(['/customer/events', eventId, 'photos']);
      return;
    }
    this.router.navigate(['/customer/events']);
  }
}
