import { DatePipe } from '@angular/common';
import { HttpErrorResponse } from '@angular/common/http';
import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, minLength, required } from '@angular/forms/signals';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { IonContent, IonFooter, IonIcon, IonSpinner, ToastController } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  albumsOutline,
  calendarOutline,
  gitMergeOutline,
  keyOutline,
  locationOutline,
  lockOpenOutline,
  moonOutline,
  phonePortraitOutline,
  shieldCheckmarkOutline,
  sunnyOutline,
} from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import type {
  ExistingSignInFormModel,
  InviteMode,
  InvitePreview,
  JoinViewState,
  SetPasswordFormModel,
} from '../../core/model/invite.model';
import { InviteService } from '../../core/services/invite.service';

@Component({
  selector: 'app-join-invite',
  templateUrl: 'join-invite.page.html',
  styleUrls: ['join-invite.page.scss'],
  imports: [DatePipe, FormField, IonContent, IonFooter, IonIcon, IonSpinner, RouterLink],
})
export class JoinInvitePage implements OnInit {
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  protected readonly auth = inject(AuthService);
  private readonly inviteApi = inject(InviteService);
  private readonly toastCtrl = inject(ToastController);

  protected readonly isDark = signal(document.documentElement.classList.contains('dark'));
  protected readonly mode = signal<InviteMode>('join');
  protected readonly token = signal('');
  protected readonly isLoading = signal(true);
  protected readonly isSubmitting = signal(false);
  protected readonly loadError = signal('');
  protected readonly errorMessage = signal('');
  protected readonly preview = signal<InvitePreview | null>(null);
  protected readonly viewState = signal<JoinViewState>('new');

  protected readonly heroStudio = computed(() => this.preview()?.studioName || 'Easy Album Studio');
  protected readonly heroTitle = computed(
    () => this.preview()?.eventName || this.preview()?.clientName || 'Client Gallery',
  );
  protected readonly signedInLabel = computed(
    () => this.auth.user()?.fullName || this.auth.user()?.studioName || 'Client',
  );
  protected readonly signedInContact = computed(
    () => this.auth.user()?.phoneNumber || this.auth.user()?.email || '',
  );

  // State A: New client / default password setup
  protected readonly setPasswordModel = signal<SetPasswordFormModel>({
    fullName: '',
    defaultPassword: '',
    newPassword: '',
    confirmPassword: '',
  });
  protected readonly setPasswordForm = form(this.setPasswordModel, (p) => {
    maxLength(p.fullName, 120);
    maxLength(p.defaultPassword, 128);
    required(p.newPassword);
    minLength(p.newPassword, 12);
    maxLength(p.newPassword, 128);
    required(p.confirmPassword);
    minLength(p.confirmPassword, 12);
    maxLength(p.confirmPassword, 128);
  });

  // State B: Existing user sign in & join
  protected readonly existingModel = signal<ExistingSignInFormModel>({
    identifier: '',
    password: '',
  });
  protected readonly existingForm = form(this.existingModel, (p) => {
    required(p.identifier);
    maxLength(p.identifier, 254);
    required(p.password);
    maxLength(p.password, 128);
  });

  constructor() {
    addIcons({
      albumsOutline,
      calendarOutline,
      gitMergeOutline,
      keyOutline,
      locationOutline,
      lockOpenOutline,
      moonOutline,
      phonePortraitOutline,
      shieldCheckmarkOutline,
      sunnyOutline,
    });
  }

  async ngOnInit(): Promise<void> {
    const modeParam = this.route.snapshot.data['inviteMode'] as InviteMode | undefined;
    const resolvedMode: InviteMode = modeParam === 'invite' ? 'invite' : 'join';
    const token = this.route.snapshot.paramMap.get('token')?.trim() ?? '';

    this.mode.set(resolvedMode);
    this.token.set(token);

    if (!token || token.length < 16) {
      this.isLoading.set(false);
      this.loadError.set('This join link is incomplete or invalid. Please ask your photographer to share it again.');
      return;
    }

    await this.loadPreview(resolvedMode, token);
  }

  protected toggleTheme(): void {
    const next = !this.isDark();
    this.isDark.set(next);
    document.documentElement.classList.toggle('dark', next);
  }

  protected selectState(state: JoinViewState): void {
    this.errorMessage.set('');
    this.viewState.set(state);
  }

  protected switchAccount(): void {
    this.auth.logout();
    this.errorMessage.set('');
    this.viewState.set('existing');
  }

  protected async submitNewClient(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMessage.set('');

    const { fullName, defaultPassword, newPassword, confirmPassword } = this.setPasswordModel();
    const info = this.preview();

    if (info?.mustChangePassword && !defaultPassword.trim()) {
      this.errorMessage.set('Please enter the temporary default password shared by your photographer.');
      return;
    }
    if (newPassword.length < 12) {
      this.errorMessage.set('New password must be at least 12 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      this.errorMessage.set('New password and confirm password do not match.');
      return;
    }

    this.isSubmitting.set(true);
    try {
      const res =
        info && !info.hasAccount && this.mode() === 'invite'
          ? await this.inviteApi.acceptInvite(this.token(), newPassword, fullName)
          : await this.inviteApi.setPassword(
              this.mode(),
              this.token(),
              defaultPassword.trim(),
              newPassword,
              fullName,
            );

      this.auth.applySession({ token: res.token, user: res.user });
      await this.showToast('You have joined the gallery.');
      await this.router.navigateByUrl('/my-galleries', { replaceUrl: true });
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not complete account setup.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected async submitExistingSignIn(event: Event): Promise<void> {
    event.preventDefault();
    this.errorMessage.set('');

    const { identifier, password } = this.existingModel();
    if (!identifier.trim() || !password) {
      this.errorMessage.set('Please enter your mobile number or email and password.');
      return;
    }

    this.isSubmitting.set(true);
    try {
      await this.auth.login(identifier, password);
      await this.inviteApi.linkAuthenticated(this.mode(), this.token());
      await this.showToast('Gallery linked to your account.');
      await this.router.navigateByUrl('/my-galleries', { replaceUrl: true });
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Sign in or gallery linking failed.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  protected async submitAlreadyLoggedIn(): Promise<void> {
    this.errorMessage.set('');
    this.isSubmitting.set(true);
    try {
      await this.inviteApi.linkAuthenticated(this.mode(), this.token());
      await this.showToast('Gallery joined successfully.');
      await this.router.navigateByUrl('/my-galleries', { replaceUrl: true });
    } catch (err) {
      this.errorMessage.set(this.extractError(err, 'Could not join this gallery.'));
    } finally {
      this.isSubmitting.set(false);
    }
  }

  private async loadPreview(mode: InviteMode, token: string): Promise<void> {
    this.isLoading.set(true);
    this.loadError.set('');
    try {
      const info = await this.inviteApi.fetchPreview(mode, token);
      this.preview.set(info);

      if (info.clientName) {
        this.setPasswordModel.update((prev) => ({ ...prev, fullName: info.clientName ?? '' }));
      }
      if (info.phoneDisplay && !info.phoneDisplay.includes('•')) {
        this.existingModel.update((prev) => ({ ...prev, identifier: info.phoneDisplay ?? '' }));
      }

      if (this.auth.hasValidSession()) {
        this.viewState.set('logged-in');
      } else if (info.mustChangePassword || !info.hasAccount) {
        this.viewState.set('new');
      } else {
        this.viewState.set('existing');
      }
    } catch (err) {
      this.loadError.set(
        this.extractError(err, 'This invite link is invalid or has expired.'),
      );
    } finally {
      this.isLoading.set(false);
    }
  }

  private async showToast(message: string): Promise<void> {
    const toast = await this.toastCtrl.create({
      message,
      duration: 2200,
      position: 'bottom',
    });
    await toast.present();
  }

  private extractError(err: unknown, fallback: string): string {
    if (err instanceof HttpErrorResponse) {
      const body = err.error as { error?: string; message?: string } | null;
      if (body?.error) return body.error;
      if (body?.message) return body.message;
    }
    return fallback;
  }
}
