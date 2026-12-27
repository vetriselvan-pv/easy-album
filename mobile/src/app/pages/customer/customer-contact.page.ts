import { Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import {
  IonButton,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';

@Component({
  selector: 'app-customer-contact',
  imports: [
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardContent,
    IonButton,
    IonIcon,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Contact</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-card>
        <ion-card-header>
          <ion-card-title style="font-size:17px">Photography Studio</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <p style="margin:0;color:#584141;font-size:13px">
            Book an appointment or reach out to your studio for album design updates and delivery.
          </p>
        </ion-card-content>
      </ion-card>

      <ion-card>
        <ion-card-header>
          <ion-card-title style="font-size:17px">Designer and Developer</ion-card-title>
        </ion-card-header>
        <ion-card-content>
          <p style="margin:0;font-weight:600">Vetriselvan Panneerselvam</p>
          <p style="margin:4px 0 0;color:#584141;font-size:13px">Easy Album Mobile Studio</p>
        </ion-card-content>
      </ion-card>

      <div style="padding:12px 16px 24px">
        <ion-button expand="block" color="danger" fill="outline" (click)="signOut()">
          <ion-icon name="log-out-outline" slot="start"></ion-icon>
          Sign Out
        </ion-button>
      </div>
    </ion-content>
  `,
})
export class CustomerContactPage {
  private auth = inject(AuthService);
  private router = inject(Router);

  signOut() {
    this.auth.logout();
    this.router.navigateByUrl('/login', { replaceUrl: true });
  }
}
