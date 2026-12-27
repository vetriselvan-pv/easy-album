import { Component } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { addIcons } from 'ionicons';
import {
  albumsOutline,
  callOutline,
  calendarOutline,
  cardOutline,
  checkmarkCircle,
  closeOutline,
  copyOutline,
  downloadOutline,
  ellipseOutline,
  ellipsisHorizontalOutline,
  imagesOutline,
  logOutOutline,
  peopleOutline,
  personOutline,
  saveOutline,
  sendOutline,
  serverOutline,
  shieldCheckmarkOutline,
} from 'ionicons/icons';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet],
})
export class AppComponent {
  constructor() {
    addIcons({
      'albums-outline': albumsOutline,
      'call-outline': callOutline,
      'calendar-outline': calendarOutline,
      'card-outline': cardOutline,
      'checkmark-circle': checkmarkCircle,
      'close-outline': closeOutline,
      'copy-outline': copyOutline,
      'download-outline': downloadOutline,
      'ellipse-outline': ellipseOutline,
      'ellipsis-horizontal-outline': ellipsisHorizontalOutline,
      'images-outline': imagesOutline,
      'log-out-outline': logOutOutline,
      'people-outline': peopleOutline,
      'person-outline': personOutline,
      'save-outline': saveOutline,
      'send-outline': sendOutline,
      'server-outline': serverOutline,
      'shield-checkmark-outline': shieldCheckmarkOutline,
    });
  }
}
