import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { UserRole } from '../../../core/model/auth.model';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './login.html',
})
export class Login implements OnInit {
  private _router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);
  private fb = inject(FormBuilder);

  isLoginMode = signal(true);
  useWhatsAppOtp = signal(false);
  otpSent = signal(false);
  devOtpHint = signal('');
  infoMessage = signal('');

  isLoading = signal(false);
  error = signal('');

  authForm = this.fb.group({
    email: ['', [Validators.required, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
    fullName: ['', [Validators.maxLength(120)]],
    studioName: ['', [Validators.maxLength(120)]],
    role: ['photographer' as UserRole],
  });

  otpForm = this.fb.group({
    phoneNumber: ['', [Validators.required, Validators.maxLength(30)]],
    otp: ['', [Validators.pattern(/^\d{6}$/)]],
  });

  ngOnInit() {
    const mode = this.route.snapshot.queryParamMap.get('mode');
    const role = this.route.snapshot.queryParamMap.get('role');
    if (role === 'customer' || role === 'photographer') {
      this.authForm.controls.role.setValue(role);
    }
    if (mode === 'register' && this.isLoginMode()) {
      this.toggleMode();
    } else if (mode === 'otp') {
      this.setLoginMethod(true);
    }
  }

  setLoginMethod(useOtp: boolean) {
    this.useWhatsAppOtp.set(useOtp);
    this.error.set('');
    this.infoMessage.set('');
    if (!useOtp) {
      this.otpSent.set(false);
      this.devOtpHint.set('');
    }
  }

  toggleMode() {
    const nextIsLoginMode = !this.isLoginMode();
    this.isLoginMode.set(nextIsLoginMode);
    this.useWhatsAppOtp.set(false);
    this.otpSent.set(false);
    this.devOtpHint.set('');
    this.infoMessage.set('');
    this.error.set('');

    const passwordControl = this.authForm.controls.password;
    if (nextIsLoginMode) {
      passwordControl.setValidators([Validators.required, Validators.maxLength(128)]);
    } else {
      passwordControl.setValidators([
        Validators.required,
        Validators.minLength(12),
        Validators.maxLength(128),
      ]);
    }
    passwordControl.updateValueAndValidity();
  }

  onSubmit() {
    const identifierControl = this.authForm.controls.email;
    if (typeof identifierControl.value === 'string') {
      identifierControl.setValue(identifierControl.value.trim());
    }
    this.authForm.markAllAsTouched();
    if (this.authForm.invalid) return;

    this.isLoading.set(true);
    this.error.set('');

    const identifier = this.authForm.value.email?.trim() ?? '';
    const password = this.authForm.value.password ?? '';
    const fullName = this.authForm.value.fullName?.trim();
    const studioName = this.authForm.value.studioName?.trim();
    const role: UserRole = this.authForm.value.role === 'customer' ? 'customer' : 'photographer';

    const request$ = this.isLoginMode()
      ? this.auth.login({ identifier, password })
      : this.auth.register({
          ...(identifier.includes('@') ? { email: identifier } : { phoneNumber: identifier }),
          password,
          role,
          ...(fullName ? { fullName } : {}),
          ...(role === 'photographer' && studioName ? { studioName } : {}),
        });

    request$.subscribe({
      next: () => {
        this.isLoading.set(false);
        this.navigateAfterAuth();
      },
      error: (err) => {
        const detailMessage = err.error?.details?.[0]?.message;
        this.error.set(detailMessage || err.error?.error || 'Authentication failed');
        this.isLoading.set(false);
      },
    });
  }

  sendOtp() {
    this.otpForm.controls.phoneNumber.markAsTouched();
    if (this.otpForm.controls.phoneNumber.invalid || this.isLoading()) return;

    const phoneNumber = (this.otpForm.value.phoneNumber ?? '').trim();
    this.isLoading.set(true);
    this.error.set('');
    this.infoMessage.set('');
    this.devOtpHint.set('');

    this.auth.sendWhatsAppOtp(phoneNumber).subscribe({
      next: (res) => {
        this.isLoading.set(false);
        this.otpSent.set(true);
        this.infoMessage.set(res.message);
        if (res.devOtp) {
          this.devOtpHint.set(res.devOtp);
        }
        this.otpForm.controls.otp.setValidators([Validators.required, Validators.pattern(/^\d{6}$/)]);
        this.otpForm.controls.otp.updateValueAndValidity();
      },
      error: (err) => {
        const detailMessage = err.error?.details?.[0]?.message;
        this.error.set(detailMessage || err.error?.error || 'Failed to send WhatsApp OTP');
        this.isLoading.set(false);
      },
    });
  }

  verifyOtp() {
    this.otpForm.markAllAsTouched();
    if (this.otpForm.invalid || this.isLoading()) return;

    const phoneNumber = (this.otpForm.value.phoneNumber ?? '').trim();
    const otp = (this.otpForm.value.otp ?? '').trim();
    this.isLoading.set(true);
    this.error.set('');

    this.auth.verifyWhatsAppOtp(phoneNumber, otp).subscribe({
      next: () => {
        this.isLoading.set(false);
        this.navigateAfterAuth();
      },
      error: (err) => {
        const detailMessage = err.error?.details?.[0]?.message;
        this.error.set(detailMessage || err.error?.error || 'OTP verification failed');
        this.isLoading.set(false);
      },
    });
  }

  resetOtpStep() {
    this.otpSent.set(false);
    this.devOtpHint.set('');
    this.infoMessage.set('');
    this.error.set('');
    this.otpForm.controls.otp.setValue('');
    this.otpForm.controls.otp.clearValidators();
    this.otpForm.controls.otp.updateValueAndValidity();
  }

  private navigateAfterAuth() {
    const redirect = this.route.snapshot.queryParamMap.get('redirect');
    if (redirect && redirect.startsWith('/')) {
      this._router.navigateByUrl(redirect);
      return;
    }
    this._router.navigate([this.auth.getHomeRoute()]);
  }
}
