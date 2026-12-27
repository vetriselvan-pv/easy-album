import { Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';

@Component({
  selector: 'app-customer-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="events">
          <ion-icon name="images-outline"></ion-icon>
          <ion-label>My Events</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="contact">
          <ion-icon name="call-outline"></ion-icon>
          <ion-label>Contact</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class CustomerTabsPage {}
