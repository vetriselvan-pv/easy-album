import {
  Component,
  ElementRef,
  OnDestroy,
  QueryList,
  ViewChildren,
  computed,
  inject,
  signal,
} from '@angular/core';
import { HttpErrorResponse } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormField, form, maxLength, minLength, required } from '@angular/forms/signals';
import { IonContent, IonFooter, IonIcon, IonSpinner } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  albumsOutline,
  cameraOutline,
  eyeOffOutline,
  eyeOutline,
  moonOutline,
  personOutline,
  settingsOutline,
  sunnyOutline,
} from 'ionicons/icons';
import { getApiBaseUrl, getDefaultApiBaseUrl, setApiBaseUrl } from '../../core/api.config';
import { AuthService } from '../../core/auth.service';
import type {
  PasswordLoginFormModel,
  RegisterFormModel,
  RegisterRole,
  SignInMethod,
} from '../../core/model/auth.model';

@Component({
  selector: 'app-login',
  templateUrl: 'login.page.html',
  styleUrls: ['login.page.scss'],
  imports: [FormField, IonContent, IonFooter, IonIcon, IonSpinner],
})
export class LoginPage implements OnDestroy {
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  @ViewChildren('otpInput') private otpInputs?: QueryList<ElementRef<HTMLInputElement>>;

  protected readonly isRegisterMode = signal(false);
  protected readonly signInMethod = signal<SignInMethod>('password');
  protected readonly registerRole = signal<RegisterRole>('photographer');
  protected readonly showPassword = signal(false);
  protected readonly showRegPassword = signal(false);
  protected readonly isDark = signal(document.documentElement.classList.contains('dark'));

  protected readonly isLoading = signal(false);
  protected readonly isSendingOtp = signal(false);
  protected readonly errorMessage = signal('');
  protected readonly infoMessage = signal('');
  protected readonly devOtpHint = signal('');

  protected readonly otpPhone = signal('');
  protected readonly otpDigits = signal<string[]>(['', '', '', '', '', '']);
  protected readonly otpCode = computed(() => this.otpDigits().join(''));
  protected readonly otpSent = signal(false);
  protected readonly resendSeconds = signal(0);
  protected readonly resendLabel = computed(() => {
    const s = this.resendSeconds();
    if (s <= 0) return '';
    return `Resend in 00:${String(s).padStart(2, '0')}`;
  });

  protected readonly showServerConfig = signal(false);
  protected readonly serverUrl = signal(getApiBaseUrl());
  protected readonly defaultServerUrl = getDefaultApiBaseUrl();

  protected readonly passwordModel = signal<PasswordLoginFormModel>({
    identifier: '',
    password: '',
  });

  protected readonly passwordForm = form(this.passwordModel, (p) => {
    required(p.identifier);
    maxLength(p.identifier, 254);
    required(p.password);
    maxLength(p.password, 128);
  });

  protected readonly registerModel = signal<RegisterFormModel>({
    studioName: '',
    fullName: '',
    phoneNumber: '',
    email: '',
    password: '',
  });

  protected readonly registerForm = form(this.registerModel, (p) => {
    maxLength(p.studioName, 120);
    maxLength(p.fullName, 120);
    maxLength(p.phoneNumber, 30);
    maxLength(p.email, 254);
    required(p.password);
    minLength(p.password, 12);
    maxLength(p.password, 128);
  });

  private countdownTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    addIcons({
      albumsOutline,
      cameraOutline,
      eyeOffOutline,
      eyeOutline,
      moonOutline,
      personOutline,
      settingsOutline,
      sunnyOutline,
    });
  }

  ngOnDestroy(): void {
    this.stopCountdown();
  }

  protected toggleTheme(): void {
    const next = !this.isDark();
    this.isDark.set(next);
    document.documentElement.classList.toggle('dark', next);
  }

  protected toggleMode(): void {
    this.isRegisterMode.update((v) => !v);
    this.clearFeedback();
  }

  protected selectMethod(method: SignInMethod): void {
    this.signInMethod.set(method);
    this.clearFeedback();
  }

  protected selectRole(role: RegisterRole): void {
    this.registerRole.set(role);
  }

  protected showForgotPasswordHint(): void {
    this.errorMessage.set('');
    this.infoMessage.set(
      'Clients can sign in instantly with WhatsApp OTP. Photographers can contact their studio admin to reset their password.',
    );
  }

  protected onOtpPhoneInput(event: Event): void {
    const value = (event.target as HTMLInputElement).value;
    this.otpPhone.set(value);
  }

  protected onOtpDigitInput(index: number, event: Event): void {
    const input = event.target as HTMLInputElement;
    const digit = input.value.replace(/\D/g, '').slice(-1);
    input.value = digit;
    this.otpDigits.update((prev) => {
      const next = [...prev];
      next[index] = digit;
      return next;
    });
    if (digit && index < 5) {
      this.focusOtpBox(index + 1);
    }
  }

  protected onOtpKeydown(index: number, event: KeyboardEvent): void {
    if (event.key === 'Backspace' && !this.otpDigits()[index] && index > 0) {
      this.focusOtpBox(index - 1);
    }
  }

  protected onOtpPaste(event: ClipboardEvent): void {
    const pasted = event.clipboardData?.getData('text') ?? '';
    const digits = pasted.replace(/\D/g, '').slice(0, 6);
    if (!digits) return;
    event.preventDefault();
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < digits.length; i++) {
      next[i] = digits[i];
    }
    this.otpDigits.set(next);
    const focusIdx = Math.min(digits.length, 5);
    setTimeout(() => this.focusOtpBox(focusIdx));
  }

  protected async submitPasswordLogin(event: Event): Promise<void> {
    event.preventDefault();
    this.clearFeedback();
    const { identifier, password } = this.passwordModel();
    if (!identifier.trim() || !password) {
      this.errorMessage.set('Please enter your email or mobile number and password.');
      return;
    }

    this.isLoading.set(true);
    try {
      const res = await this.auth.login(identifier, password);
      const target = res.user.role === 'customer' ? '/my-galleries' : '/events';
      await this.router.navigateByUrl(target, { replaceUrl: true });
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Sign in failed. Please check your credentials.'));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected async sendOtp(): Promise<void> {
    this.clearFeedback();
    const phone = this.otpPhone().trim();
    if (!phone) {
      this.errorMessage.set('Please enter your WhatsApp mobile number.');
      return;
    }

    this.isSendingOtp.set(true);
    try {
      const res = await this.auth.sendWhatsappOtp(phone);
      this.otpSent.set(true);
      this.infoMessage.set(res.message);
      this.startCountdown(res.resendIn || 30);

      if (res.devOtp) {
        this.devOtpHint.set(res.devOtp);
        const chars = res.devOtp.replace(/\D/g, '').slice(0, 6).split('');
        this.otpDigits.set([0, 1, 2, 3, 4, 5].map((i) => chars[i] ?? ''));
      } else {
        setTimeout(() => this.focusOtpBox(0));
      }
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not send WhatsApp OTP.'));
    } finally {
      this.isSendingOtp.set(false);
    }
  }

  protected async submitOtpLogin(event: Event): Promise<void> {
    event.preventDefault();
    this.clearFeedback();
    const phone = this.otpPhone().trim();
    const otp = this.otpCode();
    if (!phone) {
      this.errorMessage.set('Please enter your WhatsApp mobile number.');
      return;
    }
    if (!/^\d{6}$/.test(otp)) {
      this.errorMessage.set('Please enter the 6-digit OTP.');
      return;
    }

    this.isLoading.set(true);
    try {
      const res = await this.auth.verifyWhatsappOtp(phone, otp);
      const target = res.user.role === 'customer' ? '/my-galleries' : '/events';
      await this.router.navigateByUrl(target, { replaceUrl: true });
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Invalid or expired OTP.'));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected async submitRegister(event: Event): Promise<void> {
    event.preventDefault();
    this.clearFeedback();
    const { studioName, fullName, phoneNumber, email, password } = this.registerModel();

    if (!email.trim() && !phoneNumber.trim()) {
      this.errorMessage.set('Please enter either an email address or a mobile number.');
      return;
    }
    if (password.length < 12) {
      this.errorMessage.set('Password must be at least 12 characters.');
      return;
    }

    this.isLoading.set(true);
    try {
      const res = await this.auth.register({
        role: this.registerRole(),
        studioName: this.registerRole() === 'photographer' ? studioName.trim() || undefined : undefined,
        fullName: fullName.trim() || undefined,
        phoneNumber: phoneNumber.trim() || undefined,
        email: email.trim() || undefined,
        password,
      });
      const target = res.user.role === 'customer' ? '/my-galleries' : '/events';
      await this.router.navigateByUrl(target, { replaceUrl: true });
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not create your account.'));
    } finally {
      this.isLoading.set(false);
    }
  }

  protected saveServerUrl(): void {
    setApiBaseUrl(this.serverUrl());
    this.serverUrl.set(getApiBaseUrl());
    this.errorMessage.set('');
    this.infoMessage.set(`API URL set to ${this.serverUrl()}`);
  }

  protected onServerUrlInput(event: Event): void {
    this.serverUrl.set((event.target as HTMLInputElement).value);
  }

  private focusOtpBox(index: number): void {
    const inputs = this.otpInputs?.toArray();
    inputs?.[index]?.nativeElement.focus();
  }

  private startCountdown(seconds: number): void {
    this.stopCountdown();
    this.resendSeconds.set(seconds);
    this.countdownTimer = setInterval(() => {
      const next = this.resendSeconds() - 1;
      if (next <= 0) {
        this.resendSeconds.set(0);
        this.stopCountdown();
      } else {
        this.resendSeconds.set(next);
      }
    }, 1000);
  }

  private stopCountdown(): void {
    if (this.countdownTimer !== null) {
      clearInterval(this.countdownTimer);
      this.countdownTimer = null;
    }
  }

  private clearFeedback(): void {
    this.errorMessage.set('');
    this.infoMessage.set('');
    this.devOtpHint.set('');
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: string; message?: string } | null;
      if (body?.error) return body.error;
      if (body?.message) return body.message;
      if (err.status === 0) {
        return `Cannot reach backend at ${getApiBaseUrl()}. Check Server URL below.`;
      }
    }
    return fallback;
  }
}
