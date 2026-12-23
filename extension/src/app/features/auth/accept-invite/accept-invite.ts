import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { AuthService, InviteInfoResponse } from '../../../core/services/auth.service';
import { CustomerService } from '../../../core/services/customer.service';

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
        this.activateForm.controls.fullName.setValue(info.clientName);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'Invite link is invalid or has expired.');
        this.isLoading.set(false);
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

    this.customerService.linkInvite(this.inviteToken()).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.linkedMessage.set(`Linked gallery from ${res.studioName}! Redirecting...`);
        setTimeout(() => this.router.navigate(['/customer/events']), 600);
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.error.set(err.error?.error || 'Failed to link this gallery to your account.');
      },
    });
  }

  goToLogin() {
    this.router.navigate(['/login'], {
      queryParams: { redirect: `/invite/${this.inviteToken()}` },
    });
  }
}
