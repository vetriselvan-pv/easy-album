import { Component, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonContent,
  IonIcon,
  IonInput,
  IonItem,
  IonLabel,
  IonSegment,
  IonSegmentButton,
  IonSpinner,
} from '@ionic/angular';
import { getApiBaseUrl, setApiBaseUrl } from '../../core/api.config';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-login',
  imports: [
    CommonModule,
    FormsModule,
    IonContent,
    IonCard,
    IonCardContent,
    IonItem,
    IonLabel,
    IonInput,
    IonButton,
    IonSegment,
    IonSegmentButton,
    IonSpinner,
    IonIcon,
  ],
  template: `
    <ion-content class="ion-padding">
      <div class="login-wrap">
        <div class="brand-mark">
          <div class="brand-badge">EA</div>
          <h1>Easy Album</h1>
          <p>Photography Gallery &amp; Event Studio</p>
        </div>

        <ion-card>
          <ion-card-content>
            <ion-segment
              [value]="mode()"
              (ionChange)="mode.set($any($event.detail.value)); error.set(''); notice.set('')"
              class="ion-margin-bottom"
            >
              <ion-segment-button value="password">
                <ion-label>Password</ion-label>
              </ion-segment-button>
              <ion-segment-button value="otp">
                <ion-label>WhatsApp OTP</ion-label>
              </ion-segment-button>
            </ion-segment>

            @if (mode() === 'password') {
              <form (ngSubmit)="submitPassword()">
                <ion-item lines="full">
                  <ion-input
                    label="Mobile Number or Email"
                    labelPlacement="stacked"
                    [(ngModel)]="identifier"
                    name="identifier"
                    placeholder="9876543210 or email"
                    autocomplete="username"
                  ></ion-input>
                </ion-item>

                <ion-item lines="full">
                  <ion-input
                    label="Password"
                    labelPlacement="stacked"
                    type="password"
                    [(ngModel)]="password"
                    name="password"
                    placeholder="Enter password"
                    autocomplete="current-password"
                  ></ion-input>
                </ion-item>

                <ion-button
                  expand="block"
                  type="submit"
                  class="ion-margin-top"
                  [disabled]="loading() || !identifier.trim() || !password"
                >
                  @if (loading()) {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    Sign In
                  }
                </ion-button>
              </form>
            } @else {
              <form (ngSubmit)="otpSent() ? verifyOtp() : sendOtp()">
                <ion-item lines="full">
                  <ion-input
                    label="Mobile Number"
                    labelPlacement="stacked"
                    type="tel"
                    [(ngModel)]="phone"
                    name="phone"
                    placeholder="9876543210"
                    [disabled]="otpSent()"
                  ></ion-input>
                </ion-item>

                @if (otpSent()) {
                  <ion-item lines="full">
                    <ion-input
                      label="OTP Code"
                      labelPlacement="stacked"
                      inputmode="numeric"
                      [(ngModel)]="otp"
                      name="otp"
                      placeholder="6-digit OTP"
                    ></ion-input>
                  </ion-item>
                }

                <ion-button
                  expand="block"
                  type="submit"
                  class="ion-margin-top"
                  [disabled]="loading() || !phone.trim() || (otpSent() && !otp.trim())"
                >
                  @if (loading()) {
                    <ion-spinner name="crescent"></ion-spinner>
                  } @else {
                    {{ otpSent() ? 'Verify & Sign In' : 'Send OTP' }}
                  }
                </ion-button>
              </form>
            }

            @if (error()) {
              <div class="ea-alert ea-alert--error" style="margin: 14px 0 0">{{ error() }}</div>
            }
            @if (notice()) {
              <div class="ea-alert ea-alert--success" style="margin: 14px 0 0">{{ notice() }}</div>
            }

            <div class="server-toggle">
              <ion-button fill="clear" size="small" (click)="showServer.set(!showServer())">
                <ion-icon name="server-outline" slot="start"></ion-icon>
                Server URL
              </ion-button>
            </div>

            @if (showServer()) {
              <div class="server-box">
                <ion-item lines="full">
                  <ion-input
                    label="API Base URL"
                    labelPlacement="stacked"
                    [(ngModel)]="serverUrl"
                    name="serverUrl"
                    placeholder="http://10.0.2.2:3000/api/v1"
                  ></ion-input>
                </ion-item>
                <ion-button expand="block" fill="outline" size="small" (click)="saveServer()">
                  Save Server URL
                </ion-button>
              </div>
            }
          </ion-card-content>
        </ion-card>
      </div>
    </ion-content>
  `,
  styles: [
    `
      .login-wrap {
        min-height: 100%;
        display: flex;
        flex-direction: column;
        justify-content: center;
        max-width: 440px;
        margin: 0 auto;
        padding: 24px 0;
      }
      .brand-mark {
        text-align: center;
        margin-bottom: 12px;
      }
      .brand-badge {
        width: 60px;
        height: 60px;
        border-radius: 16px;
        background: #800020;
        color: #fff;
        font-family: var(--ea-font-display);
        font-weight: 700;
        font-size: 22px;
        display: inline-flex;
        align-items: center;
        justify-content: center;
        box-shadow: 0 8px 20px rgba(128, 0, 32, 0.25);
      }
      .brand-mark h1 {
        margin: 12px 0 4px;
        font-size: 26px;
        font-weight: 700;
        color: #251819;
      }
      .brand-mark p {
        margin: 0;
        font-size: 13px;
        color: #584141;
      }
      .server-toggle {
        margin-top: 10px;
        text-align: center;
      }
      .server-box {
        margin-top: 6px;
        padding-top: 6px;
        border-top: 1px solid var(--ea-border);
      }
    `,
  ],
})
export class LoginPage {
  private auth = inject(AuthService);
  private router = inject(Router);

  mode = signal<'password' | 'otp'>('password');
  loading = signal(false);
  otpSent = signal(false);
  showServer = signal(false);
  error = signal('');
  notice = signal('');

  identifier = '';
  password = '';
  phone = '';
  otp = '';
  serverUrl = getApiBaseUrl();

  saveServer() {
    setApiBaseUrl(this.serverUrl);
    this.notice.set(`API URL set to ${getApiBaseUrl()}`);
    this.error.set('');
  }

  submitPassword() {
    if (this.loading() || !this.identifier.trim() || !this.password) return;
    this.loading.set(true);
    this.error.set('');
    this.notice.set('');

    this.auth.login(this.identifier, this.password).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl(this.auth.homeRoute(), { replaceUrl: true });
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.error || 'Sign in failed. Check credentials and server URL.');
      },
    });
  }

  sendOtp() {
    if (this.loading() || !this.phone.trim()) return;
    this.loading.set(true);
    this.error.set('');
    this.notice.set('');

    this.auth.sendOtp(this.phone).subscribe({
      next: (res) => {
        this.loading.set(false);
        this.otpSent.set(true);
        this.notice.set(
          res.devOtp ? `OTP sent (dev OTP: ${res.devOtp}).` : 'OTP sent to your WhatsApp number.',
        );
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.error || 'Could not send OTP.');
      },
    });
  }

  verifyOtp() {
    if (this.loading() || !this.phone.trim() || !this.otp.trim()) return;
    this.loading.set(true);
    this.error.set('');

    this.auth.verifyOtp(this.phone, this.otp).subscribe({
      next: () => {
        this.loading.set(false);
        this.router.navigateByUrl(this.auth.homeRoute(), { replaceUrl: true });
      },
      error: (err) => {
        this.loading.set(false);
        this.error.set(err.error?.error || 'Invalid OTP.');
      },
    });
  }
}
