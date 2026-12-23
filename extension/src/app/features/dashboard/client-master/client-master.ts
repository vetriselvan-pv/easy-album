import { Component, OnInit, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';

@Component({
  selector: 'app-client-master',
  imports: [CommonModule, ReactiveFormsModule, RouterModule],
  templateUrl: './client-master.html',
})
export class ClientMaster implements OnInit {
  private clientService = inject(ClientService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  clients = signal<Client[]>([]);
  editingClientId = signal<string | null>(null);
  isLoading = signal(true);
  isSaving = signal(false);
  invitingClientId = signal<string | null>(null);
  lastInviteUrl = signal<{ clientId: string; url: string; phoneNumber: string } | null>(null);
  error = signal('');
  successMessage = signal('');

  clientForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phoneNumber: ['', [Validators.maxLength(30)]],
    address: ['', [Validators.maxLength(300)]],
  });

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }
    this.loadClients();
  }

  loadClients() {
    this.isLoading.set(true);
    this.error.set('');
    this.clientService.getClients().subscribe({
      next: (list) => {
        this.clients.set(list);
        this.isLoading.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(this.extractError(err, 'Failed to load clients'));
        this.isLoading.set(false);
      },
    });
  }

  onSubmit() {
    this.clientForm.markAllAsTouched();
    if (this.clientForm.invalid || this.isSaving()) return;

    this.isSaving.set(true);
    this.error.set('');
    this.successMessage.set('');

    const payload = {
      name: (this.clientForm.value.name ?? '').trim(),
      email: (this.clientForm.value.email ?? '').trim() || undefined,
      phoneNumber: (this.clientForm.value.phoneNumber ?? '').trim() || undefined,
      address: (this.clientForm.value.address ?? '').trim() || undefined,
    };

    const editingId = this.editingClientId();
    const request$ = editingId
      ? this.clientService.updateClient(editingId, {
          name: payload.name,
          email: (this.clientForm.value.email ?? '').trim(),
          phoneNumber: (this.clientForm.value.phoneNumber ?? '').trim(),
          address: (this.clientForm.value.address ?? '').trim(),
        })
      : this.clientService.createClient(payload);

    request$.subscribe({
      next: (saved) => {
        if (editingId) {
          this.clients.update((list) =>
            list.map((item) => (item.id === saved.id ? saved : item)),
          );
          this.successMessage.set('Client updated.');
        } else {
          this.clients.update((list) =>
            [...list, saved].sort((a, b) => a.name.localeCompare(b.name)),
          );
          this.successMessage.set('Client added.');
        }
        this.resetForm();
        this.isSaving.set(false);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(this.extractError(err, 'Failed to save client'));
        this.isSaving.set(false);
      },
    });
  }

  startEdit(client: Client) {
    this.editingClientId.set(client.id);
    this.error.set('');
    this.successMessage.set('');
    this.clientForm.setValue({
      name: client.name,
      email: client.email ?? '',
      phoneNumber: client.phoneNumber ?? '',
      address: client.address ?? '',
    });
  }

  cancelEdit() {
    this.resetForm();
    this.error.set('');
  }

  generateInvite(client: Client) {
    if (!client.phoneNumber) {
      this.error.set('Add a mobile number to this client before generating a login invite.');
      return;
    }

    this.invitingClientId.set(client.id);
    this.error.set('');
    this.successMessage.set('');

    this.clientService.generateInvite(client.id).subscribe({
      next: (res) => {
        const url = `${window.location.origin}${res.invitePath}`;
        this.lastInviteUrl.set({ clientId: client.id, url, phoneNumber: res.phoneNumber });
        this.clients.update((list) =>
          list.map((item) => (item.id === client.id ? { ...item, loginEnabled: true } : item)),
        );
        this.invitingClientId.set(null);
        if (navigator.clipboard?.writeText) {
          navigator.clipboard.writeText(url).catch(() => {});
        }
        this.successMessage.set(`Invite link generated for ${client.name}. Share it with ${res.phoneNumber}.`);
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(this.extractError(err, 'Failed to generate invite link'));
        this.invitingClientId.set(null);
      },
    });
  }

  copyInviteUrl(url: string) {
    navigator.clipboard?.writeText(url).then(() => {
      this.successMessage.set('Invite link copied to clipboard.');
    });
  }

  deleteClient(client: Client) {
    this.error.set('');
    this.successMessage.set('');
    this.clientService.deleteClient(client.id).subscribe({
      next: () => {
        this.clients.update((list) => list.filter((item) => item.id !== client.id));
        if (this.editingClientId() === client.id) {
          this.resetForm();
        }
        this.successMessage.set('Client deleted.');
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.error.set(this.extractError(err, 'Failed to delete client'));
      },
    });
  }

  private resetForm() {
    this.editingClientId.set(null);
    this.clientForm.reset({ name: '', email: '', phoneNumber: '', address: '' });
  }

  private extractError(err: unknown, fallback: string): string {
    const httpErr = err as { error?: { error?: string; details?: { message?: string }[] } };
    return httpErr?.error?.details?.[0]?.message || httpErr?.error?.error || fallback;
  }
}
