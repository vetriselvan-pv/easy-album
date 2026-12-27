import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import {
  GalleryService,
  Shoot,
  ShootSelectionExportResponse,
} from '../../../core/services/gallery.service';

@Component({
  selector: 'app-selected-files-modal',
  imports: [CommonModule],
  templateUrl: './selected-files-modal.html',
})
export class SelectedFilesModal {
  private galleryService = inject(GalleryService);
  private authService = inject(AuthService);
  private router = inject(Router);

  readonly open = input<boolean>(false);
  readonly shoot = input<Shoot | null>(null);

  readonly closed = output<void>();

  readonly isLoading = signal(false);
  readonly error = signal('');
  readonly exportData = signal<ShootSelectionExportResponse | null>(null);
  readonly feedback = signal('');

  readonly filenames = computed(() => this.exportData()?.filenames ?? []);
  readonly fileCount = computed(() => this.filenames().length);

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const target = this.shoot();
      if (!isOpen || !target) {
        this.exportData.set(null);
        this.error.set('');
        this.feedback.set('');
        this.isLoading.set(false);
        return;
      }
      this.fetchSelections(target.id);
    });
  }

  private fetchSelections(shootId: string) {
    this.isLoading.set(true);
    this.error.set('');
    this.feedback.set('');
    this.exportData.set(null);

    this.galleryService.getShootSelections(shootId).subscribe({
      next: (res) => {
        this.exportData.set(res);
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(err.error?.error || 'Failed to load selected file names.');
        this.isLoading.set(false);
      },
    });
  }

  private fileBaseName(): string {
    const title = this.shoot()?.title?.trim() || 'selected-photos';
    const clean = title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return `${clean || 'selected-photos'}_selected`;
  }

  private triggerDownload(content: string, fileName: string, mimeType: string) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
  }

  downloadTxt() {
    const names = this.filenames();
    if (names.length === 0) return;
    this.triggerDownload(
      names.join('\n') + '\n',
      `${this.fileBaseName()}.txt`,
      'text/plain;charset=utf-8',
    );
    this.showFeedback('Downloaded .txt file list.');
  }

  downloadCsv() {
    const data = this.exportData();
    if (!data || data.filenames.length === 0) return;
    const csv =
      data.csv ||
      ['filename', ...data.filenames.map((name) => `"${name.replaceAll('"', '""')}"`)].join('\n');
    this.triggerDownload(csv + '\n', `${this.fileBaseName()}.csv`, 'text/csv;charset=utf-8');
    this.showFeedback('Downloaded .csv file list.');
  }

  copyFilenames() {
    const names = this.filenames();
    if (names.length === 0) return;
    const text = names.join('\n');
    navigator.clipboard?.writeText(text).then(
      () => this.showFeedback(`Copied ${names.length} filename${names.length === 1 ? '' : 's'} to clipboard.`),
      () => this.error.set('Could not access clipboard. Use Download .txt instead.'),
    );
  }

  private showFeedback(message: string) {
    this.feedback.set(message);
    setTimeout(() => this.feedback.set(''), 2500);
  }
}
