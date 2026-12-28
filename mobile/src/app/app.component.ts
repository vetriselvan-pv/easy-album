import { Component } from '@angular/core';
import { IonApp, IonRouterOutlet } from '@ionic/angular';
import { StudioMenuComponent } from './components/studio-menu/studio-menu.component';

@Component({
  selector: 'app-root',
  templateUrl: 'app.component.html',
  imports: [IonApp, IonRouterOutlet, StudioMenuComponent],
})
export class AppComponent {}
