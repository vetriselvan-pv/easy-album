import { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcrypt';
import { z } from 'zod';
import { Client } from '../models/Client';
import { Event } from '../models/Event';
import { NotificationLog } from '../models/NotificationLog';
import { Photo } from '../models/Photo';
import { Shoot } from '../models/Shoot';
import { User } from '../models/User';
import { isValidPhoneNumber, normalizePhoneNumber } from '../utils/phone';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const BCRYPT_SALT_ROUNDS = 12;

const createPhotographerSchema = z
  .object({
    fullName: z.string().trim().min(1, 'Full name is required').max(120),
    studioName: z.string().trim().max(120).optional().transform((v) => (v ? v : undefined)),
    email: z
      .string()
      .trim()
      .max(254)
      .optional()
      .refine((v) => !v || z.string().email().safeParse(v).success, 'Please enter a valid email address')
      .transform((v) => (v ? v.toLowerCase() : undefined)),
    phoneNumber: z
      .string()
      .trim()
      .max(30)
      .optional()
      .refine((v) => !v || isValidPhoneNumber(v), 'Please enter a valid mobile number (10-15 digits)')
      .transform((v) => (v ? normalizePhoneNumber(v) : undefined)),
    password: z.string().min(10, 'Password must be at least 10 characters').max(128),
  })
  .refine((data) => Boolean(data.email || data.phoneNumber), {
    message: 'Email or mobile number is required',
    path: ['email'],
  });

const adminRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/overview', { preValidation: [fastify.authenticateSuperAdmin] }, async () => {
    const [photographers, customers, clients, events, shoots, photos] = await Promise.all([
      User.countDocuments({ role: 'photographer' }),
      User.countDocuments({ role: 'customer' }),
      Client.countDocuments(),
      Event.countDocuments(),
      Shoot.countDocuments(),
      Photo.countDocuments({ uploadStatus: 'UPLOADED' }),
    ]);

    return { photographers, customers, clients, events, shoots, photos };
  });

  fastify.get('/photographers', { preValidation: [fastify.authenticateSuperAdmin] }, async () => {
    const photographers = await User.find({ role: 'photographer' })
      .sort({ createdAt: -1 })
      .lean();

    const rows = await Promise.all(
      photographers.map(async (user) => {
        const photographerId = user._id;
        const [clientCount, eventCount, shootCount] = await Promise.all([
          Client.countDocuments({ photographerId }),
          Event.countDocuments({ photographerId }),
          Shoot.countDocuments({ photographerId }),
        ]);

        return {
          id: user._id.toString(),
          fullName: user.fullName,
          studioName: user.studioName,
          email: user.email,
          phoneNumber: user.phoneNumber,
          role: user.role,
          clientCount,
          eventCount,
          shootCount,
          createdAt: user.createdAt,
        };
      }),
    );

    return rows;
  });

  fastify.post('/photographers', { preValidation: [fastify.authenticateSuperAdmin] }, async (request, reply) => {
    const parsed = createPhotographerSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid photographer data',
        details: parsed.error.issues,
      });
    }

    const { fullName, studioName, email, phoneNumber, password } = parsed.data;

    if (email && (await User.exists({ email }))) {
      return reply.code(409).send({ error: 'Email already in use' });
    }
    if (phoneNumber && (await User.exists({ phoneNumber }))) {
      return reply.code(409).send({ error: 'Mobile number already in use' });
    }

    try {
      const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
      const user = await User.create({
        fullName,
        studioName,
        email,
        phoneNumber,
        phoneVerified: Boolean(phoneNumber),
        passwordHash,
        role: 'photographer',
      });

      return reply.code(201).send({
        id: user.id,
        fullName: user.fullName,
        studioName: user.studioName,
        email: user.email,
        phoneNumber: user.phoneNumber,
        role: user.role,
        clientCount: 0,
        eventCount: 0,
        shootCount: 0,
        createdAt: user.createdAt,
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return reply.code(409).send({ error: 'Email or mobile number already in use' });
      }
      throw error;
    }
  });

  fastify.get('/photographers/:userId/details', { preValidation: [fastify.authenticateSuperAdmin] }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    if (!objectIdSchema.safeParse(userId).success) {
      return reply.code(400).send({ error: 'Invalid photographer id' });
    }

    const photographer = await User.findOne({ _id: userId, role: 'photographer' }).lean();
    if (!photographer) {
      return reply.code(404).send({ error: 'Photographer not found' });
    }

    const [clients, events, shoots] = await Promise.all([
      Client.find({ photographerId: userId }).sort({ createdAt: -1 }).lean(),
      Event.find({ photographerId: userId })
        .populate<{ clientId: { _id: { toString(): string }; name?: string } }>('clientId', 'name')
        .sort({ eventDate: -1, createdAt: -1 })
        .lean(),
      Shoot.find({ photographerId: userId }).sort({ createdAt: -1 }).lean(),
    ]);

    const shootIds = shoots.map((shoot) => shoot._id);
    const photoCounts =
      shootIds.length > 0
        ? await Photo.aggregate<{ _id: { toString(): string }; count: number }>([
            { $match: { shootId: { $in: shootIds }, uploadStatus: 'UPLOADED' } },
            { $group: { _id: '$shootId', count: { $sum: 1 } } },
          ])
        : [];
    const photoCountByShoot = new Map(photoCounts.map((row) => [row._id.toString(), row.count]));
    const totalPhotos = photoCounts.reduce((sum, row) => sum + row.count, 0);

    return {
      photographer: {
        id: photographer._id.toString(),
        fullName: photographer.fullName,
        studioName: photographer.studioName,
        email: photographer.email,
        phoneNumber: photographer.phoneNumber,
        role: photographer.role,
        clientCount: clients.length,
        eventCount: events.length,
        shootCount: shoots.length,
        photoCount: totalPhotos,
        createdAt: photographer.createdAt,
      },
      clients: clients.map((client) => ({
        id: client._id.toString(),
        name: client.name,
        phoneNumber: client.phoneNumber,
        email: client.email,
        address: client.address,
        loginEnabled: Boolean(client.loginEnabled),
        createdAt: client.createdAt,
      })),
      events: events.map((event) => {
        const clientObj =
          event.clientId && typeof event.clientId === 'object' && 'name' in event.clientId
            ? event.clientId
            : null;
        return {
          id: event._id.toString(),
          eventName: event.eventName || clientObj?.name || 'Scheduled Event',
          clientName: clientObj?.name,
          eventDate: event.eventDate,
          eventLocation: event.eventLocation,
          eventContact: event.eventContact,
          feeAmount: event.feeAmount ?? 0,
          services: event.services ?? [],
        };
      }),
      galleries: shoots.map((shoot) => ({
        id: shoot._id.toString(),
        title: shoot.title,
        clientName: shoot.clientName,
        eventId: shoot.eventId?.toString(),
        status: shoot.status,
        selectionLimit: shoot.selectionLimit,
        expiresAt: shoot.expiresAt,
        photoCount: photoCountByShoot.get(shoot._id.toString()) ?? 0,
        createdAt: shoot.createdAt,
      })),
    };
  });

  fastify.delete('/photographers/:userId', { preValidation: [fastify.authenticateSuperAdmin] }, async (request, reply) => {
    const { userId } = request.params as { userId: string };
    if (!objectIdSchema.safeParse(userId).success) {
      return reply.code(400).send({ error: 'Invalid photographer id' });
    }

    const currentUserId = (request.user as { userId: string }).userId;
    if (userId === currentUserId) {
      return reply.code(400).send({ error: 'You cannot delete your own account' });
    }

    const deleted = await User.findOneAndDelete({ _id: userId, role: 'photographer' });
    if (!deleted) {
      return reply.code(404).send({ error: 'Photographer not found' });
    }

    return reply.code(204).send();
  });

  fastify.get('/users', { preValidation: [fastify.authenticateSuperAdmin] }, async () => {
    const users = await User.find().sort({ createdAt: -1 }).lean();
    return users.map((user) => ({
      id: user._id.toString(),
      fullName: user.fullName,
      studioName: user.studioName,
      email: user.email,
      phoneNumber: user.phoneNumber,
      role: user.role,
      createdAt: user.createdAt,
    }));
  });

  fastify.get('/notifications', { preValidation: [fastify.authenticateSuperAdmin] }, async () => {
    const logs = await NotificationLog.find().sort({ createdAt: -1 }).limit(100).lean();
    return logs.map((log) => ({
      id: log._id.toString(),
      recipientPhone: log.recipientPhone,
      recipientRole: log.recipientRole,
      eventType: log.eventType,
      message: log.message,
      status: log.status,
      error: log.error,
      createdAt: log.createdAt,
    }));
  });
};

export default adminRoutes;
