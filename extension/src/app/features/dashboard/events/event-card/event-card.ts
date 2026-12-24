import { Component, input, output, signal } from '@angular/core';
import { CommonModule } from '@angular/common';
import { RouterModule } from '@angular/router';
import {
  EVENT_SERVICE_OPTIONS,
  EventServiceType,
  PhotoEvent,
} from '../../../../core/services/event.service';

export interface EventJoinLinkState {
  eventId: string;
  url: string;
  requiresPhoneMatch: boolean;
}

@Component({
  selector: 'app-event-card',
  imports: [CommonModule, RouterModule],
  templateUrl: './event-card.html',
  styleUrl: './event-card.scss',
})
export class EventCard {
  readonly event = input.required<PhotoEvent>();
  readonly isSharing = input<boolean>(false);
  readonly joinLink = input<EventJoinLinkState | null>(null);

  readonly shareLink = output<PhotoEvent>();
  readonly edit = output<PhotoEvent>();
  readonly remove = output<PhotoEvent>();
  readonly copyId = output<string>();
  readonly copyUrl = output<string>();

  readonly copiedId = signal(false);

  serviceLabel(service: EventServiceType): string {
    return EVENT_SERVICE_OPTIONS.find((opt) => opt.value === service)?.label ?? service;
  }

  onCopyId() {
    this.copyId.emit(this.event().id);
    this.copiedId.set(true);
    setTimeout(() => this.copiedId.set(false), 1600);
  }
}
