import { Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  IonContent,
  IonFooter,
  IonHeader,
  IonIcon,
  MenuController,
} from '@ionic/angular';
import { addIcons } from 'ionicons';
import { cameraOutline, codeSlashOutline, menuOutline } from 'ionicons/icons';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-contact',
  templateUrl: 'contact.page.html',
  styleUrls: ['contact.page.scss'],
  imports: [IonContent, IonFooter, IonHeader, IonIcon, RouterLink],
})
export class ContactPage {
  private readonly auth = inject(AuthService);
  private readonly menuCtrl = inject(MenuController);

  protected readonly isCustomer = computed(() => this.auth.user()?.role === 'customer');
  protected readonly studioName = computed(
    () => (!this.isCustomer() && this.auth.user()?.studioName) || 'Easy Album Photography Studio',
  );
  protected readonly studioPhone = computed(
    () => (!this.isCustomer() && this.auth.user()?.phoneNumber) || '+91 98765 43210',
  );
  protected readonly studioEmail = computed(
    () => (!this.isCustomer() && this.auth.user()?.email) || 'studio@easyalbum.example',
  );
  protected readonly studioInstagramUrl = 'https://www.instagram.com/easyalbum';

  protected readonly developer = {
    name: 'Vetriselvan Panneerselvam',
    role: 'Designer and Developer',
    product: 'Easy Album Studio Suite',
    email: 'dev.vetriselvan@gmail.com',
    instagramUrl: 'https://www.instagram.com/vetriselvan',
    linkedinUrl: 'https://www.linkedin.com/in/vetriselvan',
    note: 'Reach out for technical support, feature requests, or custom studio enhancements.',
  };

  constructor() {
    addIcons({ cameraOutline, codeSlashOutline, menuOutline });
  }

  protected async openMenu(): Promise<void> {
    await this.menuCtrl.open('studio-menu');
  }
}
