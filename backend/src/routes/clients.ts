import { FastifyPluginAsync } from 'fastify';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Client } from '../models/Client';
import { Event } from '../models/Event';
import { User } from '../models/User';
import { whatsappService } from '../services/whatsapp';
import { isValidPhoneNumber, normalizePhoneNumber } from '../utils/phone';
import { photographerScope } from '../utils/rbac';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;

const optionalTrimmed = (max: number, label: string) =>
  z
    .string()
    .trim()
    .max(max, `${label} must be at most ${max} characters`)
    .optional()
    .transform((value) => (value ? value : undefined));

const optionalEmail = z
  .string()
  .trim()
  .max(254, 'Email must be at most 254 characters')
  .optional()
  .refine((value) => !value || z.string().email().safeParse(value).success, 'Please enter a valid email')
  .transform((value) => (value ? value.toLowerCase() : undefined));

const optionalPhone = z
  .string()
  .trim()
  .max(30, 'Mobile number must be at most 30 characters')
  .optional()
  .refine(
    (value) => !value || isValidPhoneNumber(value),
    'Please enter a valid mobile number (10-15 digits)',
  )
  .transform((value) => (value ? value : undefined));

const createClientSchema = z.object({
  name: z.string().trim().min(1, 'Client name is required').max(120, 'Client name must be at most 120 characters'),
  email: optionalEmail,
  address: optionalTrimmed(300, 'Client address'),
  phoneNumber: optionalPhone,
});

const updateClientSchema = z
  .object({
    name: z.string().trim().min(1, 'Client name is required').max(120).optional(),
    email: z.string().trim().max(254).optional(),
    address: z.string().trim().max(300).optional(),
    phoneNumber: z.string().trim().max(30).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one field must be provided');

function hashInviteToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

function serializeClient(doc: {
  _id: { toString(): string };
  customerUserId?: { toString(): string } | null;
  name: string;
  email?: string;
  address?: string;
  phoneNumber?: string;
  normalizedPhone?: string;
  loginEnabled?: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}) {
  return {
    id: doc._id.toString(),
    name: doc.name,
    email: doc.email,
    address: doc.address,
    phoneNumber: doc.phoneNumber,
    normalizedPhone: doc.normalizedPhone,
    loginEnabled: Boolean(doc.loginEnabled || doc.customerUserId),
    isLinked: Boolean(doc.customerUserId),
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

const clientRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post('/', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const parsed = createClientSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid client data', details: parsed.error.issues });
    }

    const photographerId = (request.user as { userId: string }).userId;
    const normalizedPhone = parsed.data.phoneNumber
      ? normalizePhoneNumber(parsed.data.phoneNumber)
      : undefined;

    try {
      const client = await Client.create({
        photographerId,
        name: parsed.data.name,
        email: parsed.data.email,
        address: parsed.data.address,
        phoneNumber: parsed.data.phoneNumber,
        normalizedPhone,
      });

      return reply.code(201).send(serializeClient(client));
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return reply.code(409).send({ error: 'A client with this mobile number already exists in your studio' });
      }
      throw error;
    }
  });

  fastify.get('/', { preValidation: [fastify.authenticate] }, async (request) => {
    const clients = await Client.find(photographerScope(request.user)).sort({ name: 1, createdAt: -1 }).lean();
    return clients.map(serializeClient);
  });

  fastify.get('/:clientId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { clientId } = request.params as { clientId: string };
    if (!objectIdSchema.safeParse(clientId).success) {
      return reply.code(400).send({ error: 'Invalid client id' });
    }

    const client = await Client.findOne(photographerScope(request.user, { _id: clientId })).lean();
    if (!client) return reply.code(404).send({ error: 'Client not found' });
    return serializeClient(client);
  });

  fastify.patch('/:clientId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { clientId } = request.params as { clientId: string };
    const parsed = updateClientSchema.safeParse(request.body);
    if (!objectIdSchema.safeParse(clientId).success || !parsed.success) {
      return reply.code(400).send({
        error: 'Invalid client update',
        details: parsed.success ? undefined : parsed.error.issues,
      });
    }

    const updateSet: Record<string, unknown> = {};
    const updateUnset: Record<string, 1> = {};

    if (parsed.data.name !== undefined) updateSet['name'] = parsed.data.name;
    if (parsed.data.address !== undefined) updateSet['address'] = parsed.data.address;
    if (parsed.data.email !== undefined) {
      if (!parsed.data.email) {
        updateUnset['email'] = 1;
      } else if (!z.string().email().safeParse(parsed.data.email).success) {
        return reply.code(400).send({ error: 'Please enter a valid email' });
      } else {
        updateSet['email'] = parsed.data.email.toLowerCase();
      }
    }
    if (parsed.data.phoneNumber !== undefined) {
      if (!parsed.data.phoneNumber) {
        updateUnset['phoneNumber'] = 1;
        updateUnset['normalizedPhone'] = 1;
      } else if (!isValidPhoneNumber(parsed.data.phoneNumber)) {
        return reply.code(400).send({ error: 'Please enter a valid mobile number (10-15 digits)' });
      } else {
        updateSet['phoneNumber'] = parsed.data.phoneNumber;
        updateSet['normalizedPhone'] = normalizePhoneNumber(parsed.data.phoneNumber);
      }
    }

    const updateDoc: Record<string, unknown> = {};
    if (Object.keys(updateSet).length > 0) updateDoc['$set'] = updateSet;
    if (Object.keys(updateUnset).length > 0) updateDoc['$unset'] = updateUnset;

    try {
      const client = await Client.findOneAndUpdate(
        photographerScope(request.user, { _id: clientId }),
        updateDoc,
        { new: true, runValidators: true },
      ).lean();
      if (!client) return reply.code(404).send({ error: 'Client not found' });
      return serializeClient(client);
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return reply.code(409).send({ error: 'A client with this mobile number already exists in your studio' });
      }
      throw error;
    }
  });

  // Generate or rotate a 7-day invite link so the customer can activate login using their mobile number.
  fastify.post('/:clientId/invite', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { clientId } = request.params as { clientId: string };
    if (!objectIdSchema.safeParse(clientId).success) {
      return reply.code(400).send({ error: 'Invalid client id' });
    }

    const client = await Client.findOne(photographerScope(request.user, { _id: clientId }));
    if (!client) return reply.code(404).send({ error: 'Client not found' });

    const normalizedPhone = client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : '');
    if (!normalizedPhone || normalizedPhone.length < 10) {
      return reply.code(400).send({
        error: 'Add a valid mobile number to this client before generating a login invite',
      });
    }

    const inviteToken = randomBytes(32).toString('base64url');
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS);

    client.normalizedPhone = normalizedPhone;
    client.inviteTokenHash = hashInviteToken(inviteToken);
    client.inviteExpiresAt = inviteExpiresAt;
    client.loginEnabled = true;
    await client.save();

    const photographer = await User.findById(client.photographerId, { fullName: 1, studioName: 1 }).lean();
    const studioName = photographer?.studioName || photographer?.fullName || 'Photography Studio';
    const inviteUrl = whatsappService.buildAppUrl(`/#/invite/${inviteToken}`);

    await whatsappService.notifySafe({
      to: normalizedPhone,
      recipientRole: 'customer',
      eventType: 'CLIENT_INVITE',
      photographerId: client.photographerId,
      message: `Hello ${client.name}, ${studioName} has invited you to access your Easy Album galleries. Open this link to sign in or activate your account: ${inviteUrl}`,
    });

    return reply.code(201).send({
      clientId: client.id,
      phoneNumber: client.phoneNumber,
      inviteToken,
      invitePath: `/#/invite/${inviteToken}`,
      expiresAt: inviteExpiresAt,
    });
  });

  fastify.delete('/:clientId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { clientId } = request.params as { clientId: string };
    if (!objectIdSchema.safeParse(clientId).success) {
      return reply.code(400).send({ error: 'Invalid client id' });
    }

    const client = await Client.findOne(photographerScope(request.user, { _id: clientId }));
    if (!client) return reply.code(404).send({ error: 'Client not found' });

    const linkedEvent = await Event.exists(photographerScope(request.user, { clientId }));
    if (linkedEvent) {
      return reply.code(409).send({ error: 'Cannot delete a client that is linked to an event' });
    }

    await client.deleteOne();
    return reply.code(204).send();
  });
};

export default clientRoutes;
