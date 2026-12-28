import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { FormField, form, maxLength, required } from '@angular/forms/signals';
import {
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  MenuController,
  ToastController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { menuOutline } from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';
import type { StudioPreferences, StudioSettingsModel } from '../../core/model/settings.model';

const PREFS_STORAGE_KEY = 'studioPreferences';

@Component({
  selector: 'app-settings',
  templateUrl: 'settings.page.html',
  styleUrls: ['settings.page.scss'],
  imports: [FormField, IonContent, IonFooter, IonHeader, IonIcon],
})
export class SettingsPage implements OnInit {
  private readonly auth = inject(AuthService);
  private readonly menuCtrl = inject(MenuController);
  private readonly toastCtrl = inject(ToastController);

  protected readonly isDark = signal(document.documentElement.classList.contains('dark'));
  protected readonly whatsappOnSelection = signal(true);
  protected readonly watermarkPreviews = signal(true);

  protected readonly settingsModel = signal<StudioSettingsModel>({
    studioName: '',
    ownerName: '',
    phoneNumber: '',
    email: '',
  });

  protected readonly settingsForm = form(this.settingsModel, (p) => {
    required(p.ownerName);
    maxLength(p.studioName, 120);
    maxLength(p.ownerName, 120);
    maxLength(p.phoneNumber, 30);
    maxLength(p.email, 254);
  });

  protected readonly displayStudio = computed(
    () => this.settingsModel().studioName.trim() || this.settingsModel().ownerName.trim() || 'Easy Album Studio',
  );

  protected readonly initials = computed(() => {
    const label = this.displayStudio();
    const parts = label.trim().split(/\s+/).filter(Boolean);
    if (!parts.length) return 'EA';
    if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
    return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
  });

  constructor() {
    addIcons({ menuOutline });
  }

  ngOnInit(): void {
    const user = this.auth.user();
    if (user) {
      this.settingsModel.set({
        studioName: user.studioName ?? '',
        ownerName: user.fullName ?? '',
        phoneNumber: user.phoneNumber ?? '',
        email: user.email ?? '',
      });
    }
    this.loadPreferences();
  }

  protected async openMenu(): Promise<void> {
    await this.menuCtrl.open('studio-menu');
  }

  protected toggleTheme(): void {
    const next = !this.isDark();
    this.isDark.set(next);
    document.documentElement.classList.toggle('dark', next);
  }

  protected async saveChanges(event: Event): Promise<void> {
    event.preventDefault();
    const { studioName, ownerName, phoneNumber, email } = this.settingsModel();
    const prefs: StudioPreferences = {
      whatsappOnSelection: this.whatsappOnSelection(),
      watermarkPreviews: this.watermarkPreviews(),
    };

    try {
      sessionStorage.setItem(PREFS_STORAGE_KEY, JSON.stringify(prefs));
    } catch {
      // Ignore storage access errors.
    }

    const currentToken = this.auth.token();
    const currentUser = this.auth.user();
    if (currentToken && currentUser) {
      this.auth.applySession({
        token: currentToken,
        user: {
          ...currentUser,
          studioName: studioName.trim() || undefined,
          fullName: ownerName.trim() || undefined,
          phoneNumber: phoneNumber.trim() || undefined,
          email: email.trim() || undefined,
        },
      });
    }

    const toast = await this.toastCtrl.create({
      message: 'Settings saved for this session.',
      duration: 2000,
      position: 'bottom',
    });
    await toast.present();
  }

  private loadPreferences(): void {
    try {
      const raw = sessionStorage.getItem(PREFS_STORAGE_KEY);
      if (!raw) return;
      const parsed = JSON.parse(raw) as Partial<StudioPreferences>;
      if (typeof parsed.whatsappOnSelection === 'boolean') {
        this.whatsappOnSelection.set(parsed.whatsappOnSelection);
      }
      if (typeof parsed.watermarkPreviews === 'boolean') {
        this.watermarkPreviews.set(parsed.watermarkPreviews);
      }
    } catch {
      // Use defaults.
    }
  }
}
