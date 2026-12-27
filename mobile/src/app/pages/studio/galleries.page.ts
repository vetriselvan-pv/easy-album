import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  IonButton,
  IonButtons,
  IonCard,
  IonCardContent,
  IonCardHeader,
  IonCardSubtitle,
  IonCardTitle,
  IonContent,
  IonHeader,
  IonIcon,
  IonModal,
  IonRefresher,
  IonRefresherContent,
  IonSpinner,
  IonTitle,
  IonToolbar,
} from '@ionic/angular';
import { AuthService } from '../../core/auth.service';
import {
  DataService,
  SelectionExport,
  ShootItem,
  ShootStatus,
  isSelectionCompleted,
  nextShootAction,
  shootStatusLabel,
} from '../../core/data.service';

@Component({
  selector: 'app-galleries',
  imports: [
    CommonModule,
    IonHeader,
    IonToolbar,
    IonTitle,
    IonContent,
    IonRefresher,
    IonRefresherContent,
    IonCard,
    IonCardHeader,
    IonCardTitle,
    IonCardSubtitle,
    IonCardContent,
    IonButton,
    IonButtons,
    IonIcon,
    IonModal,
    IonSpinner,
  ],
  template: `
    <ion-header>
      <ion-toolbar>
        <ion-title>Galleries</ion-title>
      </ion-toolbar>
    </ion-header>

    <ion-content>
      <ion-refresher slot="fixed" (ionRefresh)="load($event)">
        <ion-refresher-content></ion-refresher-content>
      </ion-refresher>

      @if (notice()) {
        <div class="ea-alert ea-alert--success">{{ notice() }}</div>
      }
      @if (error()) {
        <div class="ea-alert ea-alert--error">{{ error() }}</div>
      }

      @if (loading()) {
        <div class="ea-empty"><ion-spinner name="crescent" color="primary"></ion-spinner></div>
      } @else if (galleries().length === 0) {
        <div class="ea-empty">No galleries created yet.</div>
      } @else {
        @for (gal of galleries(); track gal.id) {
          <ion-card>
            <ion-card-header>
              <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:8px">
                <div>
                  <ion-card-title style="font-size:17px">{{ gal.title }}</ion-card-title>
                  <ion-card-subtitle>
                    {{ gal.clientName }} · Limit {{ gal.selectionLimit }}
                  </ion-card-subtitle>
                </div>
                <span class="ea-badge" [class]="badgeClass(gal.status)">
                  {{ statusLabel(gal.status) }}
                </span>
              </div>
            </ion-card-header>
            <ion-card-content>
              <p style="margin:0 0 10px;font-size:12px;color:#584141" class="ea-tabular">
                Expires {{ gal.expiresAt | date: 'mediumDate' }}
              </p>

              <div style="display:flex;flex-wrap:wrap;gap:8px">
                @if (isCompleted(gal.status)) {
                  <ion-button size="small" fill="outline" (click)="openFiles(gal)">
                    <ion-icon name="download-outline" slot="start"></ion-icon>
                    Selected Files
                  </ion-button>
                }
                @if (nextAction(gal.status); as action) {
                  <ion-button size="small" (click)="advance(gal, action.status)">
                    {{ action.label }}
                  </ion-button>
                }
              </div>
            </ion-card-content>
          </ion-card>
        }
      }

      <!-- Selected Files Modal -->
      <ion-modal [isOpen]="filesShoot() !== null" (didDismiss)="filesShoot.set(null)">
        <ng-template>
          <ion-header>
            <ion-toolbar>
              <ion-title>Selected Files</ion-title>
              <ion-buttons slot="end">
                <ion-button (click)="filesShoot.set(null)">Close</ion-button>
              </ion-buttons>
            </ion-toolbar>
          </ion-header>
          <ion-content class="ion-padding">
            @if (loadingFiles()) {
              <div class="ea-empty"><ion-spinner name="crescent" color="primary"></ion-spinner></div>
            } @else if (fileExport(); as exp) {
              <p style="margin-top:0;font-weight:600" class="ea-tabular">
                {{ exp.filenames.length }} selected file(s)
              </p>
              <div style="display:flex;gap:8px;margin-bottom:14px">
                <ion-button size="small" (click)="copyFiles(exp.filenames)">
                  <ion-icon name="copy-outline" slot="start"></ion-icon>
                  Copy List
                </ion-button>
                <ion-button size="small" fill="outline" (click)="downloadTxt(exp.filenames)">
                  <ion-icon name="download-outline" slot="start"></ion-icon>
                  .txt
                </ion-button>
              </div>
              <div
                class="ea-mono"
                style="background:#f7f2f1;border:1px solid #e6dcdd;border-radius:10px;padding:12px;font-size:12px;line-height:1.8"
              >
                @for (name of exp.filenames; track $index) {
                  <div>{{ name }}</div>
                }
              </div>
            } @else {
              <div class="ea-empty">No selected photos found.</div>
            }
          </ion-content>
        </ng-template>
      </ion-modal>
    </ion-content>
  `,
})
export class GalleriesPage implements OnInit {
  private data = inject(DataService);
  private auth = inject(AuthService);
  private router = inject(Router);

  galleries = signal<ShootItem[]>([]);
  loading = signal(true);
  error = signal('');
  notice = signal('');

  filesShoot = signal<ShootItem | null>(null);
  fileExport = signal<SelectionExport | null>(null);
  loadingFiles = signal(false);

  readonly statusLabel = shootStatusLabel;
  readonly isCompleted = isSelectionCompleted;
  readonly nextAction = nextShootAction;

  ngOnInit() {
    this.load();
  }

  load(event?: CustomEvent) {
    this.error.set('');
    this.data.getShoots().subscribe({
      next: (list) => {
        this.galleries.set(list);
        this.loading.set(false);
        event?.detail?.complete?.();
      },
      error: (err) => {
        if (err.status === 401) {
          this.auth.logout();
          this.router.navigateByUrl('/login', { replaceUrl: true });
          return;
        }
        this.error.set(err.error?.error || 'Failed to load galleries.');
        this.loading.set(false);
        event?.detail?.complete?.();
      },
    });
  }

  badgeClass(status: ShootStatus): string {
    if (status === 'PAID' || status === 'HANDOVER_TO_CLIENT' || status === 'APPROVED') {
      return 'ea-badge--success';
    }
    if (status === 'DRAFT') return 'ea-badge--neutral';
    return 'ea-badge--primary';
  }

  advance(shoot: ShootItem, nextStatus: ShootStatus) {
    this.error.set('');
    this.notice.set('');

    if (nextStatus === 'PAID' && shoot.eventId) {
      this.data.getEventPayments(shoot.eventId).subscribe({
        next: (pay) => {
          if (pay.summary.pendingAmount > 0) {
            this.error.set(
              `Pending balance ₹${pay.summary.pendingAmount.toFixed(2)}. Record the remaining payment first.`,
            );
            this.router.navigate(['/studio/payments'], { queryParams: { eventId: shoot.eventId } });
            return;
          }
          this.applyStatus(shoot, nextStatus);
        },
        error: (err) => this.error.set(err.error?.error || 'Could not verify event payment.'),
      });
      return;
    }

    this.applyStatus(shoot, nextStatus);
  }

  private applyStatus(shoot: ShootItem, nextStatus: ShootStatus) {
    this.data.updateShootStatus(shoot.id, nextStatus).subscribe({
      next: () => {
        this.galleries.update((list) =>
          list.map((g) => (g.id === shoot.id ? { ...g, status: nextStatus } : g)),
        );
        this.notice.set(`Updated to ${shootStatusLabel(nextStatus)}.`);
        setTimeout(() => this.notice.set(''), 2500);
      },
      error: (err) => {
        this.error.set(err.error?.error || 'Failed to update status.');
      },
    });
  }

  openFiles(shoot: ShootItem) {
    this.filesShoot.set(shoot);
    this.fileExport.set(null);
    this.loadingFiles.set(true);
    this.data.getShootSelections(shoot.id).subscribe({
      next: (res) => {
        this.fileExport.set(res);
        this.loadingFiles.set(false);
      },
      error: (err) => {
        this.loadingFiles.set(false);
        this.error.set(err.error?.error || 'Failed to load selected filenames.');
        this.filesShoot.set(null);
      },
    });
  }

  copyFiles(names: string[]) {
    navigator.clipboard?.writeText(names.join('\n')).then(() => {
      this.notice.set(`Copied ${names.length} filename(s).`);
      setTimeout(() => this.notice.set(''), 2500);
    });
  }

  downloadTxt(names: string[]) {
    const blob = new Blob([names.join('\n') + '\n'], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${(this.filesShoot()?.title || 'selected').toLowerCase().replace(/[^a-z0-9]+/g, '-')}_selected.txt`;
    a.click();
    URL.revokeObjectURL(url);
  }
}
