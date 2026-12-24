import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterModule } from '@angular/router';
import { JoinLinkInfoResponse } from '../../../core/model/auth.model';
import { CustomerService } from '../../../core/services/customer.service';
import { AuthService } from '../../../core/services/auth.service';

@Component({
  selector: 'app-join-event',
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './join-event.html',
})
export class JoinEvent implements OnInit {
  private route = inject(ActivatedRoute);
  private router = inject(Router);
  private fb = inject(FormBuilder);
  private authService = inject(AuthService);
  private customerService = inject(CustomerService);

  joinToken = signal('');
  joinInfo = signal<JoinLinkInfoResponse | null>(null);
  isLoading = signal(true);
  isJoining = signal(false);
  isLoggedIn = signal(false);
  error = signal('');
  successMessage = signal('');

  setPasswordForm = this.fb.group({
    fullName: ['', [Validators.maxLength(120)]],
    defaultPassword: ['', [Validators.required, Validators.maxLength(128)]],
    newPassword: ['', [Validators.required, Validators.minLength(12), Validators.maxLength(128)]],
    confirmPassword: ['', [Validators.required, Validators.maxLength(128)]],
  });

  loginJoinForm = this.fb.group({
    identifier: ['', [Validators.required, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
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
          this.setPasswordForm.controls.fullName.setValue(info.clientName);
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'This event join link is invalid or has expired.');
        this.isLoading.set(false);
      },
    });
  }

  submitSetPassword() {
    this.setPasswordForm.markAllAsTouched();
    if (this.setPasswordForm.invalid || this.isJoining() || !this.joinToken()) return;

    const newPassword = this.setPasswordForm.value.newPassword ?? '';
    const confirmPassword = this.setPasswordForm.value.confirmPassword ?? '';
    if (newPassword !== confirmPassword) {
      this.error.set('New password and confirmation do not match.');
      return;
    }

    this.isJoining.set(true);
    this.error.set('');

    this.authService
      .setPasswordFromJoin(
        this.joinToken(),
        this.setPasswordForm.value.defaultPassword ?? '',
        newPassword,
        this.setPasswordForm.value.fullName ?? undefined,
      )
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

  signInAndJoin() {
    this.loginJoinForm.markAllAsTouched();
    if (this.loginJoinForm.invalid || this.isJoining() || !this.joinToken()) return;

    this.isJoining.set(true);
    this.error.set('');

    const identifier = (this.loginJoinForm.value.identifier ?? '').trim();
    const password = this.loginJoinForm.value.password ?? '';

    this.authService.login({ identifier, password }).subscribe({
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
