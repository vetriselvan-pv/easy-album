import { Component, OnInit, inject, signal } from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthService, UserRole } from '../../../core/services/auth.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './login.html',
})
export class Login implements OnInit {
  private router = inject(Router);
  private route = inject(ActivatedRoute);
  private auth = inject(AuthService);
  private fb = inject(FormBuilder);

  isLoginMode = signal(true);
  isLoading = signal(false);
  error = signal('');

  authForm = this.fb.group({
    email: ['', [Validators.required, Validators.maxLength(254)]],
    password: ['', [Validators.required, Validators.maxLength(128)]],
    fullName: ['', [Validators.maxLength(120)]],
    studioName: ['', [Validators.maxLength(120)]],
    role: ['photographer' as UserRole],
  });

  ngOnInit() {
    const mode = this.route.snapshot.queryParamMap.get('mode');
    const role = this.route.snapshot.queryParamMap.get('role');
    if (role === 'customer' || role === 'photographer') {
      this.authForm.controls.role.setValue(role);
    }
    if (mode === 'register' && this.isLoginMode()) {
      this.toggleMode();
    }
  }

  toggleMode() {
    const nextIsLoginMode = !this.isLoginMode();
    this.isLoginMode.set(nextIsLoginMode);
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
        const redirect = this.route.snapshot.queryParamMap.get('redirect');
        if (redirect && redirect.startsWith('/')) {
          this.router.navigateByUrl(redirect);
          return;
        }
        this.router.navigate([this.auth.getHomeRoute()]);
      },
      error: (err) => {
        const detailMessage = err.error?.details?.[0]?.message;
        this.error.set(detailMessage || err.error?.error || 'Authentication failed');
        this.isLoading.set(false);
      },
    });
  }
}
