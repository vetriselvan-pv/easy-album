import { Component } from '@angular/core';
import { IonIcon, IonLabel, IonTabBar, IonTabButton, IonTabs } from '@ionic/angular';

@Component({
  selector: 'app-studio-tabs',
  imports: [IonTabs, IonTabBar, IonTabButton, IonIcon, IonLabel],
  template: `
    <ion-tabs>
      <ion-tab-bar slot="bottom">
        <ion-tab-button tab="events">
          <ion-icon name="calendar-outline"></ion-icon>
          <ion-label>Events</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="clients">
          <ion-icon name="people-outline"></ion-icon>
          <ion-label>Clients</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="galleries">
          <ion-icon name="albums-outline"></ion-icon>
          <ion-label>Galleries</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="payments">
          <ion-icon name="card-outline"></ion-icon>
          <ion-label>Payments</ion-label>
        </ion-tab-button>
        <ion-tab-button tab="more">
          <ion-icon name="ellipsis-horizontal-outline"></ion-icon>
          <ion-label>More</ion-label>
        </ion-tab-button>
      </ion-tab-bar>
    </ion-tabs>
  `,
})
export class StudioTabsPage {}
