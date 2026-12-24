import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { CustomerService } from '../../../core/services/customer.service';
import { InviteInfoResponse } from '../../../core/model/auth.model';

@Component({
  selector: 'app-accept-invite',
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './accept-invite.html',
})
export class AcceptInvite implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private customerService = inject(CustomerService);

  inviteToken = signal('');
  inviteInfo = signal<InviteInfoResponse | null>(null);
  isLoading = signal(true);
  isSubmitting = signal(false);
  isLoggedIn = signal(false);
  error = signal('');
  linkedMessage = signal('');

  // For clients created with a temporary default password.
  setPasswordForm = this.fb.group({
    fullName: ['', [Validators.maxLength(120)]],
    defaultPassword: ['', [Validators.required, Validators.maxLength(128)]],
    newPassword: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
    confirmPassword: ['', [Validators.required, Validators.maxLength(128)]],
  });

  // For existing users who need to sign in directly on this join screen.
  loginJoinForm = this.fb.group({
    identifier: ['', [Validators.required, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
  });

  // Legacy fallback for invite links generated without a pre-created user account.
  activateForm = this.fb.group({
    fullName: ['', [Validators.maxLength(120)]],
    password: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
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
        this.setPasswordForm.controls.fullName.setValue(info.clientName);
        this.activateForm.controls.fullName.setValue(info.clientName);
        this.loginJoinForm.controls.identifier.setValue(info.phoneNumber || info.email || '');
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'Invite link is invalid or has expired.');
        this.isLoading.set(false);
      },
    });
  }

  submitSetPassword() {
    this.setPasswordForm.markAllAsTouched();
    if (this.setPasswordForm.invalid || this.isSubmitting()) return;

    const newPassword = this.setPasswordForm.value.newPassword ?? '';
    const confirmPassword = this.setPasswordForm.value.confirmPassword ?? '';
    if (newPassword !== confirmPassword) {
      this.error.set('New password and confirmation do not match.');
      return;
    }

    this.isSubmitting.set(true);
    this.error.set('');

    this.authService
      .setPasswordFromInvite(
        this.inviteToken(),
        this.setPasswordForm.value.defaultPassword ?? '',
        newPassword,
        this.setPasswordForm.value.fullName ?? undefined,
      )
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

  signInAndJoin() {
    this.loginJoinForm.markAllAsTouched();
    if (this.loginJoinForm.invalid || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.error.set('');

    const identifier = (this.loginJoinForm.value.identifier ?? '').trim();
    const password = this.loginJoinForm.value.password ?? '';

    this.authService.login({ identifier, password }).subscribe({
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

  activateAccount() {
    this.activateForm.markAllAsTouched();
    if (this.activateForm.invalid || this.isSubmitting()) return;

    this.isSubmitting.set(true);
    this.error.set('');

    this.authService
      .acceptInvite(
        this.inviteToken(),
        this.activateForm.value.password ?? '',
        this.activateForm.value.fullName ?? undefined,
      )
      .subscribe({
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
