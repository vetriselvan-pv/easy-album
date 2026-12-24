import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { CommonModule } from '@angular/common';
import {
  FormField,
  form,
  maxLength,
  minLength,
  pattern,
  readonly,
  required,
} from '@angular/forms/signals';
import { AuthService } from '../../../core/services/auth.service';
import { LoginFormModel, OtpFormModel, UserRole } from '../../../core/model/auth.model';

@Component({
  selector: 'app-login',
  imports: [FormField, CommonModule],
  templateUrl: './login.html',
})
export class Login implements OnInit {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);

  isLoginMode = signal(true);
  useWhatsAppOtp = signal(false);
  otpSent = signal(false);
  devOtpHint = signal('');
  infoMessage = signal('');

  isLoading = signal(false);
  error = signal('');

  readonly authModel = signal<LoginFormModel>({
    email: '',
    password: '',
    fullName: '',
    studioName: '',
    role: 'photographer',
  });

  readonly authForm = form(this.authModel, (p) => {
    required(p.email);
    maxLength(p.email, 254);
    required(p.password);
    maxLength(p.password, 128);
    minLength(p.password, () => (this.isLoginMode() ? 0 : 12));
    maxLength(p.fullName, 120);
    maxLength(p.studioName, 120);
  });

  readonly otpModel = signal<OtpFormModel>({
    phoneNumber: '',
    otp: '',
  });

  readonly otpForm = form(this.otpModel, (p) => {
    required(p.phoneNumber);
    maxLength(p.phoneNumber, 30);
    readonly(p.phoneNumber, () => this.otpSent());
    required(p.otp, { when: () => this.otpSent() });
    pattern(p.otp, /^\d{6}$/, { when: () => this.otpSent() });
  });

  ngOnInit() {
    const mode = this.route.snapshot.queryParamMap.get('mode');
    const role = this.route.snapshot.queryParamMap.get('role');
    if (role === 'customer' || role === 'photographer') {
      this.authModel.update((curr) => ({ ...curr, role }));
    }
    if (mode === 'register' && this.isLoginMode()) {
      this.toggleMode();
    } else if (mode === 'otp') {
      this.setLoginMethod(true);
    }
  }

  hasMinLengthError(): boolean {
    return this.authForm.password().errors().some((e) => e.kind === 'minLength');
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
    this.isLoginMode.update((mode) => !mode);
    this.useWhatsAppOtp.set(false);
    this.otpSent.set(false);
    this.devOtpHint.set('');
    this.infoMessage.set('');
    this.error.set('');
  }

  onSubmit(event?: Event) {
    event?.preventDefault();
    this.authModel.update((curr) => ({ ...curr, email: curr.email.trim() }));
    this.authForm().markAsTouched();
    if (this.authForm().invalid()) return;

    this.isLoading.set(true);
    this.error.set('');

    const model = this.authModel();
    const identifier = model.email.trim();
    const password = model.password;
    const fullName = model.fullName.trim();
    const studioName = model.studioName.trim();
    const role: UserRole = model.role === 'customer' ? 'customer' : 'photographer';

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

  onOtpSubmit(event?: Event) {
    event?.preventDefault();
    if (this.otpSent()) {
      this.verifyOtp();
    } else {
      this.sendOtp();
    }
  }

  sendOtp() {
    this.otpForm.phoneNumber().markAsTouched();
    if (this.otpForm.phoneNumber().invalid() || this.isLoading()) return;

    const phoneNumber = this.otpModel().phoneNumber.trim();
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
      },
      error: (err) => {
        const detailMessage = err.error?.details?.[0]?.message;
        this.error.set(detailMessage || err.error?.error || 'Failed to send WhatsApp OTP');
        this.isLoading.set(false);
      },
    });
  }

  verifyOtp() {
    this.otpForm().markAsTouched();
    if (this.otpForm().invalid() || this.isLoading()) return;

    const { phoneNumber, otp } = this.otpModel();
    this.isLoading.set(true);
    this.error.set('');

    this.auth.verifyWhatsAppOtp(phoneNumber.trim(), otp.trim()).subscribe({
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
    this.otpModel.update((curr) => ({ ...curr, otp: '' }));
  }

  private navigateAfterAuth() {
    const redirect = this.route.snapshot.queryParamMap.get('redirect');
    if (redirect && redirect.startsWith('/')) {
      this.router.navigateByUrl(redirect);
      return;
    }
    this.router.navigate([this.auth.getHomeRoute()]);
  }
}
