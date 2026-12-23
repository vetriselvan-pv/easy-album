import { Component, ElementRef, HostListener, inject, input, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router } from '@angular/router';
import {
  AppNotification,
  AppNotificationType,
  NotificationService,
} from '../../core/services/notification.service';

@Component({
  selector: 'app-notification-bell',
  imports: [CommonModule],
  templateUrl: './notification-bell.html',
})
export class NotificationBell {
  private elementRef = inject(ElementRef<HTMLElement>);
  private router = inject(Router);
  readonly notificationService = inject(NotificationService);

  readonly variant = input<'light' | 'dark'>('dark');
  readonly align = input<'left' | 'right'>('left');
  readonly isOpen = signal(false);

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent) {
    if (!this.isOpen()) return;
    if (!this.elementRef.nativeElement.contains(event.target as Node)) {
      this.isOpen.set(false);
    }
  }

  @HostListener('document:keydown.escape')
  onEscape() {
    this.isOpen.set(false);
  }

  toggle() {
    const next = !this.isOpen();
    this.isOpen.set(next);
    if (next) {
      void this.notificationService.loadNotifications();
    }
  }

  async enableAlerts() {
    await this.notificationService.requestBrowserPermission();
  }

  async markAllRead() {
    await this.notificationService.markAllAsRead();
  }

  async openNotification(item: AppNotification) {
    await this.notificationService.markAsRead(item.id);
    this.isOpen.set(false);
    const route = this.notificationService.resolveRoute(item);
    await this.router.navigate(route);
  }

  badgeLabel(count: number): string {
    return count > 99 ? '99+' : String(count);
  }

  typeLabel(type: AppNotificationType): string {
    switch (type) {
      case 'CUSTOMER_JOINED_EVENT':
        return 'Joined';
      case 'GALLERY_PAID':
        return 'Paid';
      case 'SELECTIONS_SUBMITTED':
        return 'Selected';
      case 'GALLERY_OPENED':
        return 'Gallery';
      case 'EVENT_SCHEDULED':
        return 'Event';
      case 'EVENT_JOIN_LINK':
        return 'Join Link';
      case 'CLIENT_INVITE':
        return 'Invite';
    }
  }

  typeBadgeClasses(type: AppNotificationType): string {
    switch (type) {
      case 'GALLERY_PAID':
        return 'bg-emerald-50 text-emerald-700 ring-emerald-200';
      case 'CUSTOMER_JOINED_EVENT':
        return 'bg-sky-50 text-sky-700 ring-sky-200';
      case 'SELECTIONS_SUBMITTED':
        return 'bg-amber-50 text-amber-800 ring-amber-200';
      default:
        return 'bg-brand-soft text-brand-primary ring-brand-primary/15';
    }
  }

  formatRelativeTime(iso: string): string {
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return '';
    const diffSeconds = Math.floor((Date.now() - date.getTime()) / 1000);
    if (diffSeconds < 60) return 'Just now';
    const diffMinutes = Math.floor(diffSeconds / 60);
    if (diffMinutes < 60) return `${diffMinutes}m ago`;
    const diffHours = Math.floor(diffMinutes / 60);
    if (diffHours < 24) return `${diffHours}h ago`;
    const diffDays = Math.floor(diffHours / 24);
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  }
}
