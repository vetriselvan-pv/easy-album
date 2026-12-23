import { FastifyPluginAsync } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Client } from '../models/Client';
import { Event, EventService, eventServices } from '../models/Event';
import { User } from '../models/User';
import { whatsappService } from '../services/whatsapp';
import { appNotificationService } from '../services/app-notifications';
import { photographerScope } from '../utils/rbac';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i, 'Invalid id');
const JOIN_LINK_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const hashJoinToken = (token: string) => createHash('sha256').update(token).digest('hex');

function startOfTodayUtc(): Date {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
}

const futureDateSchema = z.coerce
  .date()
  .refine((date) => !Number.isNaN(date.getTime()), 'Please enter a valid event date')
  .refine((date) => date.getTime() >= startOfTodayUtc().getTime(), 'Event date must be today or in the future');

const servicesSchema = z
  .array(z.enum(eventServices))
  .default([])
  .transform((items) => Array.from(new Set(items)));

const createEventSchema = z.object({
  clientId: objectIdSchema,
  eventName: z
    .string()
    .trim()
    .max(160, 'Event name must be at most 160 characters')
    .optional()
    .transform((value) => (value ? value : undefined)),
  eventDate: futureDateSchema,
  eventContact: z.string().trim().min(1, 'Primary phone number is required').max(120),
  alternatePhone: z
    .string()
    .trim()
    .max(30, 'Alternative phone number must be at most 30 characters')
    .optional()
    .transform((value) => (value ? value : undefined)),
  feeAmount: z.coerce.number().finite().min(0, 'Fee amount cannot be negative').default(0),
  eventLocation: z.string().trim().min(1, 'Event location is required').max(200),
  services: servicesSchema,
  notes: z
    .string()
    .trim()
    .max(2000, 'Notes must be at most 2000 characters')
    .optional()
    .transform((value) => (value ? value : undefined)),
});

const updateEventSchema = z
  .object({
    clientId: objectIdSchema.optional(),
    eventName: z.string().trim().max(160).optional(),
    eventDate: futureDateSchema.optional(),
    eventContact: z.string().trim().min(1, 'Primary phone number is required').max(120).optional(),
    alternatePhone: z.string().trim().max(30, 'Alternative phone number must be at most 30 characters').optional(),
    feeAmount: z.coerce.number().finite().min(0, 'Fee amount cannot be negative').optional(),
    eventLocation: z.string().trim().min(1, 'Event location is required').max(200).optional(),
    services: z
      .array(z.enum(eventServices))
      .transform((items) => Array.from(new Set(items)))
      .optional(),
    notes: z.string().trim().max(2000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided');

type PopulatedClient = {
  _id: { toString(): string };
  name: string;
  address?: string;
  phoneNumber?: string;
};

function serializeEvent(doc: {
  _id: { toString(): string };
  clientId: PopulatedClient | { toString(): string };
  eventName?: string;
  eventDate: Date;
  eventContact: string;
  alternatePhone?: string;
  feeAmount?: number;
  eventLocation: string;
  services: EventService[];
  notes?: string;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  const clientObj =
    doc.clientId && typeof doc.clientId === 'object' && 'name' in doc.clientId
      ? (doc.clientId as PopulatedClient)
      : null;

  return {
    id: doc._id.toString(),
    clientId: clientObj ? clientObj._id.toString() : doc.clientId.toString(),
    client: clientObj
      ? {
          id: clientObj._id.toString(),
          name: clientObj.name,
          address: clientObj.address,
          phoneNumber: clientObj.phoneNumber,
        }
      : undefined,
    eventName: doc.eventName,
    eventDate: doc.eventDate,
    eventContact: doc.eventContact,
    alternatePhone: doc.alternatePhone,
    feeAmount: doc.feeAmount ?? 0,
    eventLocation: doc.eventLocation,
    services: doc.services ?? [],
    notes: doc.notes,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const eventRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post('/', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const parsed = createEventSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid event data', details: parsed.error.issues });
    }

    const photographerId = (request.user as { userId: string }).userId;
    const client = await Client.findOne(photographerScope(request.user, { _id: parsed.data.clientId })).lean();
    if (!client) {
      return reply.code(404).send({ error: 'Selected client not found' });
    }

    const event = await Event.create({
      photographerId: client.photographerId ?? photographerId,
      clientId: parsed.data.clientId,
      eventName: parsed.data.eventName,
      eventDate: parsed.data.eventDate,
      eventContact: parsed.data.eventContact,
      alternatePhone: parsed.data.alternatePhone,
      feeAmount: parsed.data.feeAmount,
      eventLocation: parsed.data.eventLocation,
      services: parsed.data.services,
      notes: parsed.data.notes,
    });

    const ownerPhotographer = await User.findById(event.photographerId, {
      fullName: 1,
      studioName: 1,
      phoneNumber: 1,
    }).lean();
    const studioName = ownerPhotographer?.studioName || ownerPhotographer?.fullName || 'Photography Studio';
    const dateLabel = event.eventDate.toISOString().slice(0, 10);
    const eventLabel = event.eventName || 'Event';

    await Promise.all([
      client.normalizedPhone || client.phoneNumber
        ? whatsappService.notifySafe({
            to: (client.normalizedPhone || client.phoneNumber)!,
            recipientRole: 'customer',
            eventType: 'EVENT_SCHEDULED',
            photographerId: event.photographerId,
            eventId: event._id,
            message: `Hello ${client.name}, your "${eventLabel}" with ${studioName} is scheduled for ${dateLabel} at ${event.eventLocation}.`,
          })
        : Promise.resolve(null),
      ownerPhotographer?.phoneNumber
        ? whatsappService.notifySafe({
            to: ownerPhotographer.phoneNumber,
            recipientRole: 'photographer',
            eventType: 'EVENT_SCHEDULED',
            photographerId: event.photographerId,
            eventId: event._id,
            message: `New event booked: "${eventLabel}" for ${client.name} on ${dateLabel} at ${event.eventLocation}.`,
          })
        : Promise.resolve(null),
      appNotificationService.notifySafe({
        recipientUserId: event.photographerId,
        recipientRole: 'photographer',
        type: 'EVENT_SCHEDULED',
        title: 'Event Scheduled',
        body: `"${eventLabel}" for ${client.name} on ${dateLabel} at ${event.eventLocation}.`,
        eventId: event._id,
      }),
      client.customerUserId
        ? appNotificationService.notifySafe({
            recipientUserId: client.customerUserId,
            recipientRole: 'customer',
            type: 'EVENT_SCHEDULED',
            title: 'Event Scheduled',
            body: `Your "${eventLabel}" with ${studioName} is scheduled for ${dateLabel}.`,
            eventId: event._id,
          })
        : Promise.resolve(null),
    ]);

    return reply.code(201).send(
      serializeEvent({
        _id: event._id,
        clientId: client,
        eventName: event.eventName,
        eventDate: event.eventDate,
        eventContact: event.eventContact,
        alternatePhone: event.alternatePhone,
        feeAmount: event.feeAmount,
        eventLocation: event.eventLocation,
        services: event.services,
        notes: event.notes,
        createdAt: event.createdAt,
        updatedAt: event.updatedAt,
      }),
    );
  });

  fastify.get('/', { preValidation: [fastify.authenticate] }, async (request) => {
    const events = await Event.find(photographerScope(request.user))
      .populate<{ clientId: PopulatedClient }>('clientId', 'name address phoneNumber')
      .sort({ eventDate: 1, createdAt: -1 })
      .lean();
    return events.map(serializeEvent);
  });

  fastify.get('/:eventId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    if (!objectIdSchema.safeParse(eventId).success) {
      return reply.code(400).send({ error: 'Invalid event id' });
    }

    const event = await Event.findOne(photographerScope(request.user, { _id: eventId }))
      .populate<{ clientId: PopulatedClient }>('clientId', 'name address phoneNumber')
      .lean();
    if (!event) return reply.code(404).send({ error: 'Event not found' });
    return serializeEvent(event);
  });

  fastify.patch('/:eventId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    const parsed = updateEventSchema.safeParse(request.body);
    if (!objectIdSchema.safeParse(eventId).success || !parsed.success) {
      return reply.code(400).send({
        error: 'Invalid event update',
        details: parsed.success ? undefined : parsed.error.issues,
      });
    }

    if (parsed.data.clientId) {
      const clientExists = await Client.exists(photographerScope(request.user, { _id: parsed.data.clientId }));
      if (!clientExists) {
        return reply.code(404).send({ error: 'Selected client not found' });
      }
    }

    const event = await Event.findOneAndUpdate(
      photographerScope(request.user, { _id: eventId }),
      { $set: parsed.data },
      { new: true, runValidators: true },
    )
      .populate<{ clientId: PopulatedClient }>('clientId', 'name address phoneNumber')
      .lean();
    if (!event) return reply.code(404).send({ error: 'Event not found' });
    return serializeEvent(event);
  });

  // Generate or rotate a 7-day event join link for the photographer to share with the customer.
  fastify.post('/:eventId/join-link', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    if (!objectIdSchema.safeParse(eventId).success) {
      return reply.code(400).send({ error: 'Invalid event id' });
    }

    const event = await Event.findOne(photographerScope(request.user, { _id: eventId }));
    if (!event) {
      return reply.code(404).send({ error: 'Event not found' });
    }

    const client = await Client.findById(event.clientId).lean();
    if (!client) {
      return reply.code(404).send({ error: 'Client linked to this event was not found' });
    }

    const joinToken = randomBytes(32).toString('base64url');
    const joinExpiresAt = new Date(Date.now() + JOIN_LINK_TTL_MS);

    event.joinTokenHash = hashJoinToken(joinToken);
    event.joinExpiresAt = joinExpiresAt;
    await event.save();

    const ownerPhotographer = await User.findById(event.photographerId, {
      fullName: 1,
      studioName: 1,
    }).lean();
    const studioName = ownerPhotographer?.studioName || ownerPhotographer?.fullName || 'Photography Studio';
    const joinUrl = whatsappService.buildAppUrl(`/#/join/${joinToken}`);
    const targetPhone = client.normalizedPhone || client.phoneNumber;

    if (targetPhone) {
      await whatsappService.notifySafe({
        to: targetPhone,
        recipientRole: 'customer',
        eventType: 'EVENT_JOIN_LINK',
        photographerId: event.photographerId,
        eventId: event._id,
        message: `Hello ${client.name}, ${studioName} shared a link to join your "${event.eventName || 'Event'}" gallery: ${joinUrl}`,
      });
    }

    return reply.code(201).send({
      eventId: event.id,
      eventName: event.eventName,
      joinToken,
      joinPath: `/#/join/${joinToken}`,
      expiresAt: joinExpiresAt,
      requiresPhoneMatch: Boolean(client.normalizedPhone),
    });
  });

  fastify.delete('/:eventId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    if (!objectIdSchema.safeParse(eventId).success) {
      return reply.code(400).send({ error: 'Invalid event id' });
    }

    const event = await Event.findOneAndDelete(photographerScope(request.user, { _id: eventId }));
    if (!event) return reply.code(404).send({ error: 'Event not found' });
    return reply.code(204).send();
  });
};

export default eventRoutes;
