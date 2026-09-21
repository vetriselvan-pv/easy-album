import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { CommonModule } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { AuthService } from '../../../core/services/auth.service';
import { ApiService } from '../../../core/services/api.service';

@Component({
  selector: 'app-login',
  standalone: true,
  imports: [FormsModule, CommonModule],
  templateUrl: './login.html'
})
export class Login {
  private router = inject(Router);
  private auth = inject(AuthService);
  private api = inject(ApiService);

  isLoginMode = true;
  isLoading = false;
  error = '';

  formData = {
    email: '',
    password: '',
    fullName: ''
  };

  toggleMode() {
    this.isLoginMode = !this.isLoginMode;
    this.error = '';
  }

  onSubmit() {
    this.isLoading = true;
    this.error = '';

    const path = this.isLoginMode ? '/auth/login' : '/auth/register';
    const payload = this.isLoginMode 
      ? { email: this.formData.email, password: this.formData.password }
      : this.formData;

    this.api.post<any>(path, payload).subscribe({
      next: (res) => {
        this.auth.setToken(res.token);
        this.router.navigate(['/dashboard']);
        this.isLoading = false;
      },
      error: (err) => {
        this.error = err.error?.error || 'Authentication failed';
        this.isLoading = false;
      }
    });
  }
}
