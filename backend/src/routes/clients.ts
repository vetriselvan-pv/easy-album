import { FastifyPluginAsync } from 'fastify';
import bcrypt from 'bcrypt';
import { createHash, randomBytes } from 'node:crypto';
import { z } from 'zod';
import { Client } from '../models/Client';
import { Event } from '../models/Event';
import { User } from '../models/User';
import { appNotificationService } from '../services/app-notifications';
import { whatsappService } from '../services/whatsapp';
import { isValidPhoneNumber, normalizePhoneNumber } from '../utils/phone';
import { photographerScope } from '../utils/rbac';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const BCRYPT_SALT_ROUNDS = 12;

function generateTemporaryPassword(): string {
  // Unambiguous 12-char alphanumeric temporary password (meets min-12 password policy).
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789';
  const bytes = randomBytes(12);
  let password = '';
  for (let i = 0; i < 12; i++) {
    password += alphabet[bytes[i] % alphabet.length];
  }
  return password;
}

async function findExistingUserByContact(normalizedPhone?: string, email?: string) {
  if (normalizedPhone) {
    const byPhone = await User.findOne({ phoneNumber: normalizedPhone }).lean();
    if (byPhone) return byPhone;
  }
  if (email) {
    const byEmail = await User.findOne({ email: email.toLowerCase() }).lean();
    if (byEmail) return byEmail;
  }
  return null;
}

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
  eventId: objectIdSchema.optional(),
});

const generateInviteSchema = z
  .object({
    eventId: objectIdSchema.optional(),
  })
  .optional();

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
    const email = parsed.data.email;

    if (parsed.data.eventId) {
      const eventExists = await Event.exists(
        photographerScope(request.user, { _id: parsed.data.eventId }),
      );
      if (!eventExists) {
        return reply.code(404).send({ error: 'Selected event not found' });
      }
    }

    const hasLoginContact = Boolean(normalizedPhone || email);
    const existingUser = hasLoginContact
      ? await findExistingUserByContact(normalizedPhone, email)
      : null;

    let inviteToken: string | undefined;
    let inviteTokenHash: string | undefined;
    let inviteExpiresAt: Date | undefined;
    let defaultPassword: string | undefined;
    let createdUser = false;

    if (hasLoginContact) {
      inviteToken = randomBytes(32).toString('base64url');
      inviteTokenHash = hashInviteToken(inviteToken);
      inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS);
    }

    try {
      const client = await Client.create({
        photographerId,
        name: parsed.data.name,
        email,
        address: parsed.data.address,
        phoneNumber: parsed.data.phoneNumber,
        normalizedPhone,
        loginEnabled: hasLoginContact,
        inviteTokenHash,
        inviteExpiresAt,
        inviteEventId: parsed.data.eventId,
      });

      if (hasLoginContact && !existingUser) {
        defaultPassword = generateTemporaryPassword();
        const passwordHash = await bcrypt.hash(defaultPassword, BCRYPT_SALT_ROUNDS);
        await User.create({
          phoneNumber: normalizedPhone,
          email,
          fullName: parsed.data.name,
          passwordHash,
          role: 'customer',
          mustChangePassword: true,
          phoneVerified: false,
        });
        createdUser = true;
      }

      const invitePath = inviteToken ? `/#/invite/${inviteToken}` : undefined;
      const joinUrl = invitePath ? whatsappService.buildAppUrl(invitePath) : undefined;

      if (hasLoginContact && joinUrl) {
        const photographer = await User.findById(client.photographerId, {
          fullName: 1,
          studioName: 1,
          phoneNumber: 1,
        }).lean();

        const isExisting = Boolean(existingUser);
        const shareMessage = isExisting
          ? `Join link ready for existing client "${client.name}". Share this link so they can sign in and join: ${joinUrl}`
          : `New client "${client.name}" added. Share this join link: ${joinUrl} with temporary password: ${defaultPassword} (client will be asked to set a new password on first entry).`;

        await Promise.all([
          appNotificationService.notifySafe({
            recipientUserId: client.photographerId,
            recipientRole: 'photographer',
            type: 'CLIENT_INVITE',
            title: isExisting ? 'Client Join Link Ready' : 'Client Login Created',
            body: isExisting
              ? `"${client.name}" already has an account. Share the join link so they can sign in and join.`
              : `Account created for "${client.name}". Share the join link and one-time temporary password shown after saving.`,
            eventId: parsed.data.eventId,
          }),
          photographer?.phoneNumber
            ? whatsappService.notifySafe({
                to: photographer.phoneNumber,
                recipientRole: 'photographer',
                eventType: 'CLIENT_INVITE',
                photographerId: client.photographerId,
                eventId: parsed.data.eventId,
                message: shareMessage,
              })
            : Promise.resolve(null),
        ]);
      }

      return reply.code(201).send({
        ...serializeClient(client),
        existingUser: Boolean(existingUser),
        loginCreated: createdUser,
        ...(defaultPassword ? { defaultPassword } : {}),
        ...(inviteToken ? { inviteToken, invitePath, joinUrl, expiresAt: inviteExpiresAt } : {}),
        ...(parsed.data.eventId ? { eventId: parsed.data.eventId } : {}),
      });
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

  // Generate or rotate a 7-day invite/join link.
  // If client does not exist in User table yet, create a customer account with a one-time default password.
  fastify.post('/:clientId/invite', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { clientId } = request.params as { clientId: string };
    const parsed = generateInviteSchema.safeParse(request.body);
    if (!objectIdSchema.safeParse(clientId).success || !parsed.success) {
      return reply.code(400).send({ error: 'Invalid client id' });
    }

    const eventId = parsed.data?.eventId;
    if (eventId) {
      const eventExists = await Event.exists(photographerScope(request.user, { _id: eventId }));
      if (!eventExists) {
        return reply.code(404).send({ error: 'Selected event not found' });
      }
    }

    const client = await Client.findOne(photographerScope(request.user, { _id: clientId }));
    if (!client) return reply.code(404).send({ error: 'Client not found' });

    const normalizedPhone = client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : '');
    const email = client.email;
    if ((!normalizedPhone || normalizedPhone.length < 10) && !email) {
      return reply.code(400).send({
        error: 'Add a valid mobile number or email to this client before generating a login invite',
      });
    }

    const existingUser = await findExistingUserByContact(normalizedPhone || undefined, email);
    let defaultPassword: string | undefined;
    let loginCreated = false;

    if (!existingUser) {
      defaultPassword = generateTemporaryPassword();
      const passwordHash = await bcrypt.hash(defaultPassword, BCRYPT_SALT_ROUNDS);
      await User.create({
        phoneNumber: normalizedPhone || undefined,
        email,
        fullName: client.name,
        passwordHash,
        role: 'customer',
        mustChangePassword: true,
        phoneVerified: false,
      });
      loginCreated = true;
    } else if (existingUser.mustChangePassword) {
      // Rotate temporary password if client still hasn't set their own password.
      defaultPassword = generateTemporaryPassword();
      const passwordHash = await bcrypt.hash(defaultPassword, BCRYPT_SALT_ROUNDS);
      await User.updateOne({ _id: existingUser._id }, { $set: { passwordHash } });
    }

    const inviteToken = randomBytes(32).toString('base64url');
    const inviteExpiresAt = new Date(Date.now() + INVITE_TTL_MS);

    if (normalizedPhone) client.normalizedPhone = normalizedPhone;
    client.inviteTokenHash = hashInviteToken(inviteToken);
    client.inviteExpiresAt = inviteExpiresAt;
    if (eventId) client.inviteEventId = eventId as never;
    client.loginEnabled = true;
    await client.save();

    const photographer = await User.findById(client.photographerId, {
      fullName: 1,
      studioName: 1,
      phoneNumber: 1,
    }).lean();
    const invitePath = `/#/invite/${inviteToken}`;
    const joinUrl = whatsappService.buildAppUrl(invitePath);
    const isExisting = Boolean(existingUser && !existingUser.mustChangePassword);

    await Promise.all([
      appNotificationService.notifySafe({
        recipientUserId: client.photographerId,
        recipientRole: 'photographer',
        type: 'CLIENT_INVITE',
        title: isExisting ? 'Client Join Link Ready' : 'Client Login Link Ready',
        body: isExisting
          ? `Share the join link with "${client.name}" so they can sign in and join.`
          : `Share the join link and temporary password with "${client.name}".`,
        eventId: eventId ?? client.inviteEventId,
      }),
      photographer?.phoneNumber
        ? whatsappService.notifySafe({
            to: photographer.phoneNumber,
            recipientRole: 'photographer',
            eventType: 'CLIENT_INVITE',
            photographerId: client.photographerId,
            eventId: eventId ?? client.inviteEventId,
            message: isExisting
              ? `Join link for "${client.name}": ${joinUrl}`
              : `Join link for "${client.name}": ${joinUrl} | Temporary password: ${defaultPassword}`,
          })
        : Promise.resolve(null),
    ]);

    return reply.code(201).send({
      clientId: client.id,
      phoneNumber: client.phoneNumber,
      existingUser: isExisting,
      loginCreated,
      ...(defaultPassword ? { defaultPassword } : {}),
      inviteToken,
      invitePath,
      joinUrl,
      expiresAt: inviteExpiresAt,
      ...(eventId ? { eventId } : {}),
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
