import { EventServiceType } from '../services/event.service';

export interface EventFormModel {
  clientId: string;
  eventName: string;
  eventDate: string;
  eventContact: string;
  alternatePhone: string;
  feeAmount: number;
  eventLocation: string;
  notes: string;
}

export interface EventFormSubmitPayload extends EventFormModel {
  editingEventId: string | null;
  services: EventServiceType[];
}
