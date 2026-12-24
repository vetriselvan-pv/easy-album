import { Component, OnInit, computed, inject, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormBuilder, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { Router, RouterModule } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { Client, ClientService } from '../../../core/services/client.service';
import { EventService, PhotoEvent } from '../../../core/services/event.service';
import { Drawer } from '../../../shared/ui/drawer/drawer';

interface ShareInviteBundle {
  clientId: string;
  clientName: string;
  contact: string;
  url: string;
  existingUser: boolean;
  defaultPassword?: string;
}

@Component({
  selector: 'app-client-master',
  imports: [CommonModule, FormsModule, ReactiveFormsModule, RouterModule, Drawer],
  templateUrl: './client-master.html',
  styleUrl: './client-master.scss',
})
export class ClientMaster implements OnInit {
  private clientService = inject(ClientService);
  private eventService = inject(EventService);
  private authService = inject(AuthService);
  private router = inject(Router);
  private fb = inject(FormBuilder);

  readonly clients = signal<Client[]>([]);
  readonly events = signal<PhotoEvent[]>([]);
  readonly searchQuery = signal('');
  readonly isDrawerOpen = signal(false);
  readonly editingClientId = signal<string | null>(null);
  readonly isLoading = signal(true);
  readonly isSaving = signal(false);
  readonly invitingClientId = signal<string | null>(null);
  readonly lastInviteUrl = signal<ShareInviteBundle | null>(null);
  readonly error = signal('');
  readonly formError = signal('');
  readonly successMessage = signal('');

  readonly filteredClients = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const list = this.clients();
    if (!query) return list;
    return list.filter((c) =>
      [c.name, c.phoneNumber, c.email, c.address]
        .filter(Boolean)
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  });

  clientForm = this.fb.group({
    name: ['', [Validators.required, Validators.maxLength(120)]],
    email: ['', [Validators.email, Validators.maxLength(254)]],
    phoneNumber: ['', [Validators.maxLength(30)]],
    address: ['', [Validators.maxLength(300)]],
    eventId: [''],
  });

  async ngOnInit() {
    await this.authService.ensureSessionLoaded();
    if (!this.authService.getToken()) {
      this.router.navigate(['/login']);
      return;
    }
    this.loadClients();
    this.loadEvents();
  }

  loadEvents() {
    this.eventService.getEvents().subscribe({
      next: (list) => this.events.set(list),
      error: () => {},
    });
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

  openCreateDrawer() {
    this.resetForm();
    this.formError.set('');
    this.isDrawerOpen.set(true);
  }

  startEdit(client: Client) {
    this.editingClientId.set(client.id);
    this.formError.set('');
    this.clientForm.setValue({
      name: client.name,
      email: client.email ?? '',
      phoneNumber: client.phoneNumber ?? '',
      address: client.address ?? '',
      eventId: '',
    });
    this.isDrawerOpen.set(true);
  }

  closeDrawer() {
    this.isDrawerOpen.set(false);
    this.resetForm();
    this.formError.set('');
  }

  onSubmit() {
    this.clientForm.markAllAsTouched();
    if (this.clientForm.invalid || this.isSaving()) return;

    this.isSaving.set(true);
    this.formError.set('');
    this.error.set('');
    this.successMessage.set('');

    const payload = {
      name: (this.clientForm.value.name ?? '').trim(),
      email: (this.clientForm.value.email ?? '').trim() || undefined,
      phoneNumber: (this.clientForm.value.phoneNumber ?? '').trim() || undefined,
      address: (this.clientForm.value.address ?? '').trim() || undefined,
      eventId: (this.clientForm.value.eventId ?? '').trim() || undefined,
    };

    const editingId = this.editingClientId();
    if (editingId) {
      this.clientService
        .updateClient(editingId, {
          name: payload.name,
          email: (this.clientForm.value.email ?? '').trim(),
          phoneNumber: (this.clientForm.value.phoneNumber ?? '').trim(),
          address: (this.clientForm.value.address ?? '').trim(),
        })
        .subscribe({
          next: (saved) => {
            this.clients.update((list) =>
              list.map((item) => (item.id === saved.id ? saved : item)),
            );
            this.successMessage.set('Client updated.');
            this.isSaving.set(false);
            this.closeDrawer();
          },
          error: (err) => {
            if (err.status === 401) {
              this.authService.logout();
              this.router.navigate(['/login']);
              return;
            }
            this.formError.set(this.extractError(err, 'Failed to save client'));
            this.isSaving.set(false);
          },
        });
      return;
    }

    this.clientService.createClient(payload).subscribe({
      next: (saved) => {
        this.clients.update((list) =>
          [...list, saved].sort((a, b) => a.name.localeCompare(b.name)),
        );
        if (saved.invitePath) {
          const url = `${window.location.origin}${saved.invitePath}`;
          this.lastInviteUrl.set({
            clientId: saved.id,
            clientName: saved.name,
            contact: saved.phoneNumber || saved.email || '',
            url,
            existingUser: Boolean(saved.existingUser),
            defaultPassword: saved.defaultPassword,
          });
          this.successMessage.set(
            saved.existingUser
              ? `Existing user found — share the join link so ${saved.name} can sign in and join.`
              : `Client account created for ${saved.name}. Share the join link and temporary password below.`,
          );
        } else {
          this.successMessage.set('Client added.');
        }
        this.isSaving.set(false);
        this.closeDrawer();
      },
      error: (err) => {
        if (err.status === 401) {
          this.authService.logout();
          this.router.navigate(['/login']);
          return;
        }
        this.formError.set(this.extractError(err, 'Failed to save client'));
        this.isSaving.set(false);
      },
    });
  }

  generateInvite(client: Client) {
    if (!client.phoneNumber && !client.email) {
      this.error.set('Add a mobile number or email to this client before generating a login invite.');
      return;
    }

    this.invitingClientId.set(client.id);
    this.error.set('');
    this.successMessage.set('');

    this.clientService.generateInvite(client.id).subscribe({
      next: (res) => {
        const url = `${window.location.origin}${res.invitePath}`;
        this.lastInviteUrl.set({
          clientId: client.id,
          clientName: client.name,
          contact: res.phoneNumber || client.email || '',
          url,
          existingUser: Boolean(res.existingUser),
          defaultPassword: res.defaultPassword,
        });
        this.clients.update((list) =>
          list.map((item) => (item.id === client.id ? { ...item, loginEnabled: true } : item)),
        );
        this.invitingClientId.set(null);
        this.successMessage.set(
          res.defaultPassword
            ? `Join link & new temporary password generated for ${client.name}. Share both below.`
            : `Join link generated for ${client.name}. Share it so they can sign in and join.`,
        );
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

  copyText(text: string, label: string) {
    navigator.clipboard?.writeText(text).then(() => {
      this.successMessage.set(`${label} copied to clipboard.`);
    });
  }

  copyShareMessage(invite: ShareInviteBundle) {
    const message = invite.defaultPassword
      ? `Hello ${invite.clientName}, please join your Easy Album gallery using this link:\n${invite.url}\n\nLogin ID: ${invite.contact}\nTemporary Password: ${invite.defaultPassword}\n(You will be asked to set a new password on first entry.)`
      : `Hello ${invite.clientName}, please join your Easy Album gallery using this link and sign in with your existing account:\n${invite.url}`;
    this.copyText(message, 'Share message');
  }

  dismissInvite() {
    this.lastInviteUrl.set(null);
  }

  deleteClient(client: Client) {
    this.error.set('');
    this.successMessage.set('');
    this.clientService.deleteClient(client.id).subscribe({
      next: () => {
        this.clients.update((list) => list.filter((item) => item.id !== client.id));
        if (this.editingClientId() === client.id) {
          this.closeDrawer();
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
    this.clientForm.reset({ name: '', email: '', phoneNumber: '', address: '', eventId: '' });
  }

  private extractError(err: unknown, fallback: string): string {
    const httpErr = err as { error?: { error?: string; details?: { message?: string }[] } };
    return httpErr?.error?.details?.[0]?.message || httpErr?.error?.error || fallback;
  }
}
