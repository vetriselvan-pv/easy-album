import { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcrypt';
import { randomBytes } from 'node:crypto';
import { z } from 'zod';
import { env } from '../config/env';
import { r2Service } from '../config/r2';
import { Client } from '../models/Client';
import { Event } from '../models/Event';
import { Payment } from '../models/Payment';
import { Photo } from '../models/Photo';
import { Selection } from '../models/Selection';
import { Shoot, shootStatuses } from '../models/Shoot';
import { User } from '../models/User';
import { verifyClientShootSession } from '../plugins/client-session';
import { whatsappService } from '../services/whatsapp';
import { appNotificationService } from '../services/app-notifications';
import { photographerScope } from '../utils/rbac';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const createShootSchema = z
  .object({
    clientId: objectIdSchema.optional(),
    eventId: objectIdSchema.optional(),
    clientName: z.string().trim().min(1).max(120).optional(),
    title: z.string().trim().min(1).max(160).optional(),
    pin: z.string().regex(/^\d{4,12}$/, 'PIN must be 4 to 12 digits'),
    selectionLimit: z.number().int().min(1).max(1000).default(50),
    expiresAt: z.coerce.date().refine((date) => date.getTime() > Date.now(), 'Must be in the future'),
  })
  .refine((data) => Boolean(data.clientId || data.clientName), {
    message: 'Client is required',
    path: ['clientId'],
  })
  .refine((data) => Boolean(data.eventId || data.title), {
    message: 'Event is required',
    path: ['eventId'],
  });

const galleryRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post('/', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const parsed = createShootSchema.safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'Invalid shoot data', details: parsed.error.issues });

    const photographerId = (request.user as { userId: string }).userId;
    let ownerPhotographerId: string = photographerId;
    let clientId = parsed.data.clientId;
    let eventId = parsed.data.eventId;
    let clientName = parsed.data.clientName;
    let title = parsed.data.title;

    if (clientId) {
      const client = await Client.findOne(photographerScope(request.user, { _id: clientId })).lean();
      if (!client) return reply.code(404).send({ error: 'Selected client not found' });
      clientName = client.name;
      ownerPhotographerId = client.photographerId?.toString() ?? ownerPhotographerId;
    }

    if (eventId) {
      const event = await Event.findOne(photographerScope(request.user, { _id: eventId })).lean();
      if (!event) return reply.code(404).send({ error: 'Selected event not found' });
      if (clientId && event.clientId.toString() !== clientId) {
        return reply.code(400).send({ error: 'Selected event does not belong to the selected client' });
      }
      ownerPhotographerId = event.photographerId?.toString() ?? ownerPhotographerId;
      if (!clientId) {
        clientId = event.clientId.toString();
        const eventClient = await Client.findById(clientId).lean();
        if (!eventClient) return reply.code(404).send({ error: 'Selected client not found' });
        clientName = eventClient.name;
      }
      const eventDateLabel = event.eventDate.toISOString().slice(0, 10);
      title = event.eventName || `${clientName} (${eventDateLabel})`;
    }

    const shareToken = randomBytes(32).toString('base64url');
    const shoot = await Shoot.create({
      photographerId: ownerPhotographerId,
      clientId,
      eventId,
      clientName,
      title,
      pinHash: await bcrypt.hash(parsed.data.pin, 12),
      shareToken,
      selectionLimit: parsed.data.selectionLimit,
      expiresAt: parsed.data.expiresAt,
      status: 'DRAFT',
    });

    return reply.code(201).send({
      id: shoot.id,
      clientId: shoot.clientId?.toString(),
      eventId: shoot.eventId?.toString(),
      clientName: shoot.clientName,
      title: shoot.title,
      selectionLimit: shoot.selectionLimit,
      expiresAt: shoot.expiresAt,
      status: shoot.status,
      shareToken,
      createdAt: shoot.createdAt,
    });
  });

  fastify.get('/', { preValidation: [fastify.authenticate] }, async (request) => {
    return Shoot.find(photographerScope(request.user)).select('+shareToken').sort({ createdAt: -1 }).lean();
  });

  fastify.get('/:shootId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    if (!objectIdSchema.safeParse(shootId).success) return reply.code(400).send({ error: 'Invalid shoot id' });
    const shoot = await Shoot.findOne(photographerScope(request.user, { _id: shootId }));
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    return shoot;
  });

  fastify.patch('/:shootId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    const parsed = z.object({
      clientName: z.string().trim().min(1).max(120).optional(),
      title: z.string().trim().min(1).max(160).optional(),
      pin: z.string().regex(/^\d{4,12}$/, 'PIN must be 4 to 12 digits').optional(),
      selectionLimit: z.number().int().min(1).max(1000).optional(),
      expiresAt: z.coerce.date().refine((date) => date.getTime() > Date.now(), 'Must be in the future').optional(),
    }).refine((data) => Object.keys(data).length > 0).safeParse(request.body);
    if (!objectIdSchema.safeParse(shootId).success || !parsed.success) {
      return reply.code(400).send({
        error: 'Invalid shoot update',
        details: parsed.success ? undefined : parsed.error.issues,
      });
    }
    const { pin, ...updates } = parsed.data;
    const setPayload: Record<string, unknown> = { ...updates };
    if (pin) {
      setPayload.pinHash = await bcrypt.hash(pin, 12);
    }
    const shoot = await Shoot.findOneAndUpdate(
      photographerScope(request.user, { _id: shootId }),
      { $set: setPayload },
      { new: true, runValidators: true },
    );
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    return shoot;
  });

  fastify.patch('/:shootId/status', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    const parsed = z.object({ status: z.enum(shootStatuses) }).safeParse(request.body);
    if (!objectIdSchema.safeParse(shootId).success || !parsed.success) {
      return reply.code(400).send({ error: 'Invalid shoot id or status' });
    }
    const shoot = await Shoot.findOne(photographerScope(request.user, { _id: shootId }));
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });

    if (parsed.data.status === 'PAID' && shoot.eventId) {
      const [event, payments] = await Promise.all([
        Event.findById(shoot.eventId, { feeAmount: 1 }).lean(),
        Payment.find(
          { photographerId: shoot.photographerId, eventId: shoot.eventId },
          { amount: 1 },
        ).lean(),
      ]);
      if (event) {
        const round = (v: number) => Math.round((v + Number.EPSILON) * 100) / 100;
        const feeAmount = round(Math.max(0, event.feeAmount ?? 0));
        const totalPaid = round(payments.reduce((sum, p) => sum + (p.amount || 0), 0));
        const pendingAmount = round(Math.max(0, feeAmount - totalPaid));
        if (pendingAmount > 0) {
          return reply.code(409).send({
            error: `Cannot mark as Payment Done while ₹${pendingAmount.toFixed(2)} is still pending. Please check and record the remaining payment first.`,
            paymentSummary: {
              eventId: event._id.toString(),
              feeAmount,
              totalPaid,
              pendingAmount,
              paymentCount: payments.length,
            },
          });
        }
      }
    }

    shoot.status = parsed.data.status;
    await shoot.save();

    if (parsed.data.status === 'SELECTION_OPEN' || parsed.data.status === 'PAID') {
      const [client, photographer] = await Promise.all([
        shoot.clientId
          ? Client.findById(shoot.clientId, { name: 1, phoneNumber: 1, normalizedPhone: 1, customerUserId: 1 }).lean()
          : Client.findOne({ photographerId: shoot.photographerId, name: shoot.clientName })
              .select('name phoneNumber normalizedPhone customerUserId')
              .lean(),
        User.findById(shoot.photographerId, { fullName: 1, studioName: 1 }).lean(),
      ]);
      const customerPhone = client?.normalizedPhone || client?.phoneNumber;
      const studioName = photographer?.studioName || photographer?.fullName || 'Photography Studio';
      const customerName = client?.name || shoot.clientName;

      if (parsed.data.status === 'SELECTION_OPEN') {
        await Promise.all([
          customerPhone
            ? whatsappService.notifySafe({
                to: customerPhone,
                recipientRole: 'customer',
                eventType: 'GALLERY_OPENED',
                photographerId: shoot.photographerId,
                eventId: shoot.eventId,
                shootId: shoot._id,
                message: `Hello ${customerName}, your "${shoot.title}" gallery from ${studioName} is now open for photo selection (limit: ${shoot.selectionLimit}). Sign in at ${whatsappService.buildAppUrl('/#/login')} to pick your favorites.`,
              })
            : Promise.resolve(null),
          client?.customerUserId
            ? appNotificationService.notifySafe({
                recipientUserId: client.customerUserId,
                recipientRole: 'customer',
                type: 'GALLERY_OPENED',
                title: 'Gallery Open for Selection',
                body: `Your "${shoot.title}" gallery from ${studioName} is ready for photo selection.`,
                eventId: shoot.eventId,
                shootId: shoot._id,
              })
            : Promise.resolve(null),
        ]);
      } else if (parsed.data.status === 'PAID') {
        await Promise.all([
          appNotificationService.notifySafe({
            recipientUserId: shoot.photographerId,
            recipientRole: 'photographer',
            type: 'GALLERY_PAID',
            title: 'Payment Confirmed',
            body: `${customerName} — "${shoot.title}" is marked PAID.`,
            eventId: shoot.eventId,
            shootId: shoot._id,
          }),
          customerPhone
            ? whatsappService.notifySafe({
                to: customerPhone,
                recipientRole: 'customer',
                eventType: 'GALLERY_PAID',
                photographerId: shoot.photographerId,
                eventId: shoot.eventId,
                shootId: shoot._id,
                message: `Thank you ${customerName}! Payment is confirmed for "${shoot.title}" from ${studioName}. Your high-resolution original downloads are now ready.`,
              })
            : Promise.resolve(null),
          client?.customerUserId
            ? appNotificationService.notifySafe({
                recipientUserId: client.customerUserId,
                recipientRole: 'customer',
                type: 'GALLERY_PAID',
                title: 'Downloads Ready',
                body: `Payment confirmed for "${shoot.title}" from ${studioName}.`,
                eventId: shoot.eventId,
                shootId: shoot._id,
              })
            : Promise.resolve(null),
        ]);
      }
    }

    return shoot;
  });

  fastify.delete('/:shootId', { preValidation: [fastify.authenticateSuperAdmin] }, async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    if (!objectIdSchema.safeParse(shootId).success) return reply.code(400).send({ error: 'Invalid shoot id' });
    const shoot = await Shoot.findOne(photographerScope(request.user, { _id: shootId }));
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });

    const photos = await Photo.find({ shootId }, { originalKey: 1 });
    await Promise.all(photos.map(({ originalKey }) => r2Service.deleteObject(originalKey)));
    await Promise.all([Photo.deleteMany({ shootId }), Selection.deleteOne({ shootId }), shoot.deleteOne()]);
    return reply.code(204).send();
  });

  fastify.post('/share/:shareToken/access', async (request, reply) => {
    const { shareToken } = request.params as { shareToken: string };
    const parsed = z.object({ pin: z.string().regex(/^\d{4,12}$/) }).safeParse(request.body);
    if (!parsed.success) return reply.code(400).send({ error: 'A valid PIN is required' });

    const shoot = await Shoot.findOne({ shareToken }).select('+shareToken +pinHash');
    if (!shoot || shoot.expiresAt.getTime() <= Date.now()) {
      return reply.code(404).send({ error: 'Shoot not found or expired' });
    }
    if (shoot.status === 'DRAFT') {
      return reply.code(403).send({ error: 'Client access is not available yet' });
    }
    if (!(await bcrypt.compare(parsed.data.pin, shoot.pinHash))) {
      return reply.code(401).send({ error: 'Invalid PIN' });
    }

    const sessionToken = fastify.jwt.sign(
      { scope: 'client-gallery', shootId: shoot.id },
      { expiresIn: '12h' },
    );
    return { shootId: shoot.id, sessionToken, expiresIn: 43200 };
  });

  fastify.get('/client/:shootId', async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    if (!objectIdSchema.safeParse(shootId).success) return reply.code(400).send({ error: 'Invalid shoot id' });
    if (!(await verifyClientShootSession(fastify, request, shootId))) {
      return reply.code(401).send({ error: 'A valid gallery session is required' });
    }

    const shoot = await Shoot.findById(shootId);
    if (!shoot || shoot.expiresAt.getTime() <= Date.now()) return reply.code(404).send({ error: 'Shoot not found or expired' });
    const [photos, selection] = await Promise.all([
      Photo.find({ shootId, uploadStatus: 'UPLOADED' }).sort({ sortOrder: 1, createdAt: 1 }),
      Selection.findOne({ shootId }),
    ]);
    const selectedIds = new Set((selection?.photoIds ?? []).map(String));

    return {
      shoot: {
        id: shoot.id,
        clientName: shoot.clientName,
        title: shoot.title,
        selectionLimit: shoot.selectionLimit,
        expiresAt: shoot.expiresAt,
        status: shoot.status,
      },
      photos: photos.map((photo) => ({
        id: photo.id,
        thumbnailUrl: `${env.CDN_BASE_URL}/preview/${shoot.id}/${photo.id}?width=400`,
        previewUrl: `${env.CDN_BASE_URL}/preview/${shoot.id}/${photo.id}?width=1600`,
        selected: selectedIds.has(photo.id),
      })),
    };
  });
};

export default galleryRoutes;