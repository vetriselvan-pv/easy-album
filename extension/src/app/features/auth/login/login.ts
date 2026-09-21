import { Component, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { AuthService } from '../../../core/services/auth.service';
import { ApiService } from '../../../core/services/api.service';

@Component({
  selector: 'app-login',
  imports: [ReactiveFormsModule, CommonModule],
  templateUrl: './login.html'
})
export class Login {
  private router = inject(Router);
  private auth = inject(AuthService);
  private api = inject(ApiService);
  private fb = inject(FormBuilder);

  isLoginMode = signal(true);
  isLoading = signal(false);
  error = signal('');

  authForm = this.fb.group({
    email: ['', [Validators.required, Validators.email]],
    password: ['', Validators.required],
    fullName: ['']
  });

  toggleMode() {
    this.isLoginMode.set(!this.isLoginMode());
    this.error.set('');
  }

  onSubmit() {
    if (this.authForm.invalid) return;

    this.isLoading.set(true);
    this.error.set('');

    const path = this.isLoginMode() ? '/auth/login' : '/auth/register';
    const payload = this.isLoginMode() 
      ? { email: this.authForm.value.email, password: this.authForm.value.password }
      : this.authForm.value;

    this.api.post<any>(path, payload).subscribe({
      next: (res) => {
        this.auth.setToken(res.token);
        this.router.navigate(['/dashboard']);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'Authentication failed');
        this.isLoading.set(false);
      }
    });
  }
}
