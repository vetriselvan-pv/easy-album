import { FastifyPluginAsync } from 'fastify';
import { createHash } from 'node:crypto';
import { z } from 'zod';
import { r2Service } from '../config/r2';
import { Client } from '../models/Client';
import { Event } from '../models/Event';
import { Photo } from '../models/Photo';
import { Selection } from '../models/Selection';
import { Shoot } from '../models/Shoot';
import { User } from '../models/User';
import { whatsappService } from '../services/whatsapp';
import { appNotificationService } from '../services/app-notifications';
import { normalizePhoneNumber } from '../utils/phone';
import { isSuperAdmin } from '../utils/rbac';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const saveSelectionsSchema = z.object({
  selections: z.array(
    z.object({
      photoId: objectIdSchema,
      fileName: z.string().trim().min(1, 'Image name is required').max(255),
    }),
  ),
});

const submitSelectionsSchema = z.object({
  selections: z
    .array(
      z.object({
        photoId: objectIdSchema,
        fileName: z.string().trim().min(1, 'Image name is required').max(255),
      }),
    )
    .min(1, 'Select at least one photo before submitting'),
});

const isEditableSelectionStatus = (status?: string) =>
  status === 'SELECTION_OPEN' || status === 'SELECTION_SUBMITTED';

const linkInviteSchema = z.object({
  inviteToken: z.string().trim().min(16, 'Invalid invite token').max(200),
});

const joinEventSchema = z.object({
  joinToken: z.string().trim().min(16, 'Invalid join token').max(200),
});

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const hashInviteToken = (token: string) => createHash('sha256').update(token).digest('hex');

function buildShootFilterForEvent(
  photographerId: unknown,
  eventId: string,
  eventName?: string,
  clientName?: string,
): Record<string, unknown> {
  if (eventName && clientName) {
    return {
      photographerId,
      $or: [
        { eventId },
        {
          eventId: { $exists: false },
          title: new RegExp(`^${escapeRegExp(eventName.trim())}$`, 'i'),
          clientName: new RegExp(`^${escapeRegExp(clientName.trim())}$`, 'i'),
        },
        {
          eventId: null,
          title: new RegExp(`^${escapeRegExp(eventName.trim())}$`, 'i'),
          clientName: new RegExp(`^${escapeRegExp(clientName.trim())}$`, 'i'),
        },
      ],
    };
  }
  return { photographerId, eventId };
}

type AuthenticatedUser = {
  userId: string;
  email?: string;
  phoneNumber?: string;
  role?: string;
  scope?: string;
};

type EventClientDoc = {
  _id: { toString(): string };
  customerUserId?: { toString(): string } | null;
  name: string;
  email?: string;
  phoneNumber?: string;
  normalizedPhone?: string;
};

function getCustomerPhone(user: AuthenticatedUser): string {
  return user.phoneNumber ? normalizePhoneNumber(user.phoneNumber) : '';
}

async function getLinkedClientsForUser(user: AuthenticatedUser) {
  const normalizedPhone = getCustomerPhone(user);
  const orFilters: Record<string, unknown>[] = [{ customerUserId: user.userId }];

  // Fallback for legacy unlinked client records sharing the customer's verified mobile number.
  if (normalizedPhone) {
    orFilters.push({
      customerUserId: { $exists: false },
      normalizedPhone,
    });
    orFilters.push({
      customerUserId: null,
      normalizedPhone,
    });
  }

  return Client.find({ $or: orFilters })
    .populate<{ photographerId: { _id: { toString(): string }; fullName?: string; studioName?: string } }>(
      'photographerId',
      'fullName studioName',
    )
    .lean();
}

async function findAuthorizedEvent(eventId: string, user: AuthenticatedUser) {
  const normalizedPhone = getCustomerPhone(user);
  const role = user.role ?? user.scope;

  const event = await Event.findById(eventId)
    .populate<{ clientId: EventClientDoc }>('clientId', 'customerUserId name email phoneNumber normalizedPhone')
    .lean();
  if (!event) {
    return { status: 404 as const, error: 'Event not found' };
  }

  const clientDoc =
    event.clientId && typeof event.clientId === 'object' && 'name' in event.clientId
      ? event.clientId
      : null;

  const isAdmin = isSuperAdmin(user);
  const isOwnerPhotographer = role === 'photographer' && event.photographerId.toString() === user.userId;
  const isLinkedByUserId = Boolean(clientDoc?.customerUserId?.toString() === user.userId);
  const isLegacyPhoneMatch = Boolean(
    !clientDoc?.customerUserId &&
      normalizedPhone &&
      clientDoc?.normalizedPhone === normalizedPhone,
  );

  if (!isAdmin && !isOwnerPhotographer && !isLinkedByUserId && !isLegacyPhoneMatch) {
    return { status: 403 as const, error: 'You do not have access to this event gallery' };
  }

  const photographer = await User.findById(event.photographerId, { fullName: 1, studioName: 1 }).lean();
  const studioName = photographer?.studioName || photographer?.fullName || 'Photography Studio';

  return { status: 200 as const, event, clientDoc, studioName };
}

const customerRoutes: FastifyPluginAsync = async (fastify) => {
  // Join a specific event using a photographer-shared event join link (customer must be logged in first).
  fastify.post('/join-event', { preValidation: [fastify.authenticateUser] }, async (request, reply) => {
    const parsed = joinEventSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid join token', details: parsed.error.issues });
    }

    const user = request.user as AuthenticatedUser;
    const tokenHash = hashInviteToken(parsed.data.joinToken);

    const event = await Event.findOne({
      joinTokenHash: tokenHash,
      joinExpiresAt: { $gt: new Date() },
    }).select('+joinTokenHash +joinExpiresAt');

    if (!event) {
      return reply.code(404).send({ error: 'Join link is invalid or has expired' });
    }

    const client = await Client.findOne({ _id: event.clientId, photographerId: event.photographerId });
    if (!client) {
      return reply.code(404).send({ error: 'Client record for this event was not found' });
    }

    // Security check: if the client has a registered mobile number, verify the logged-in user matches it.
    const requiredPhone =
      client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : '');
    const userPhone = getCustomerPhone(user);

    if (requiredPhone && userPhone !== requiredPhone) {
      return reply.code(403).send({
        error: `Please sign in or register with the invited mobile number ending in ${requiredPhone.slice(-4)} to join this event.`,
      });
    }

    if (client.customerUserId && client.customerUserId.toString() !== user.userId) {
      return reply.code(409).send({
        error: 'This event is already linked to another customer account.',
      });
    }

    client.customerUserId = user.userId as never;
    client.loginEnabled = true;
    await client.save();

    const [photographer, openShootExists] = await Promise.all([
      User.findById(event.photographerId, { fullName: 1, studioName: 1, phoneNumber: 1 }).lean(),
      Shoot.exists({
        photographerId: event.photographerId,
        eventId: event._id,
        status: 'SELECTION_OPEN',
      }),
    ]);

    await Promise.all([
      appNotificationService.notifySafe({
        recipientUserId: event.photographerId,
        recipientRole: 'photographer',
        type: 'CUSTOMER_JOINED_EVENT',
        title: 'Customer Joined Event',
        body: `${client.name} joined "${event.eventName || 'Event'}".`,
        eventId: event._id,
      }),
      photographer?.phoneNumber
        ? whatsappService.notifySafe({
            to: photographer.phoneNumber,
            recipientRole: 'photographer',
            eventType: 'CUSTOMER_JOINED_EVENT',
            photographerId: event.photographerId,
            eventId: event._id,
            message: `${client.name} (${userPhone || 'customer'}) has joined the "${event.eventName || 'Event'}" gallery.`,
          })
        : Promise.resolve(null),
    ]);

    return reply.send({
      joined: true,
      eventId: event.id,
      eventName: event.eventName || client.name,
      studioName: photographer?.studioName || photographer?.fullName || 'Photography Studio',
      selectionOpen: Boolean(openShootExists),
    });
  });

  // Attach another photographer's client invite to the currently logged-in customer account (merges galleries).
  fastify.post('/link-invite', { preValidation: [fastify.authenticateUser] }, async (request, reply) => {
    const parsed = linkInviteSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({ error: 'Invalid invite token', details: parsed.error.issues });
    }

    const user = request.user as AuthenticatedUser;
    const tokenHash = hashInviteToken(parsed.data.inviteToken);

    const client = await Client.findOne({
      inviteTokenHash: tokenHash,
      inviteExpiresAt: { $gt: new Date() },
    }).select('+inviteTokenHash +inviteExpiresAt');

    if (!client) {
      return reply.code(404).send({ error: 'Invite link is invalid or has expired' });
    }

    const requiredPhone =
      client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : '');
    const userPhone = getCustomerPhone(user);

    if (requiredPhone && userPhone !== requiredPhone) {
      return reply.code(403).send({
        error: `Please sign in with the invited mobile number ending in ${requiredPhone.slice(-4)} to join.`,
      });
    }
    if (!requiredPhone && client.email && user.email?.toLowerCase() !== client.email.toLowerCase()) {
      return reply.code(403).send({
        error: 'Please sign in with the invited email address to join.',
      });
    }

    if (client.customerUserId && client.customerUserId.toString() !== user.userId) {
      return reply.code(409).send({ error: 'This client invite is already linked to another account' });
    }

    const eventId = client.inviteEventId;
    client.customerUserId = user.userId as never;
    client.loginEnabled = true;
    client.inviteTokenHash = undefined;
    client.inviteExpiresAt = undefined;
    await client.save();

    const [photographer, linkedEvent, openShootExists] = await Promise.all([
      User.findById(client.photographerId, { fullName: 1, studioName: 1, phoneNumber: 1 }).lean(),
      eventId ? Event.findById(eventId, { eventName: 1 }).lean() : Promise.resolve(null),
      eventId
        ? Shoot.exists({
            photographerId: client.photographerId,
            eventId,
            status: 'SELECTION_OPEN',
          })
        : Promise.resolve(null),
    ]);

    const eventLabel = linkedEvent?.eventName || 'gallery';
    await Promise.all([
      appNotificationService.notifySafe({
        recipientUserId: client.photographerId,
        recipientRole: 'photographer',
        type: 'CUSTOMER_JOINED_EVENT',
        title: eventId ? 'Customer Joined Event' : 'Client Linked Gallery',
        body: `${client.name} joined ${eventId ? `"${eventLabel}"` : 'your studio'}.`,
        eventId: eventId ?? undefined,
      }),
      photographer?.phoneNumber
        ? whatsappService.notifySafe({
            to: photographer.phoneNumber,
            recipientRole: 'photographer',
            eventType: 'CUSTOMER_JOINED_EVENT',
            photographerId: client.photographerId,
            eventId: eventId ?? undefined,
            message: `${client.name} (${userPhone || user.email || 'customer'}) has joined ${eventId ? `"${eventLabel}"` : 'your studio'}.`,
          })
        : Promise.resolve(null),
    ]);

    return reply.send({
      linked: true,
      clientId: client.id,
      clientName: client.name,
      studioName: photographer?.studioName || photographer?.fullName || 'Photography Studio',
      eventId: eventId?.toString(),
      selectionOpen: Boolean(openShootExists),
    });
  });

  // Returns ALL joined events across linked photographers (all events for super_admin).
  fastify.get('/events', { preValidation: [fastify.authenticateUser] }, async (request) => {
    const user = request.user as AuthenticatedUser;
    const matchingClients = isSuperAdmin(user)
      ? await Client.find()
          .populate<{ photographerId: { _id: { toString(): string }; fullName?: string; studioName?: string } }>(
            'photographerId',
            'fullName studioName',
          )
          .lean()
      : await getLinkedClientsForUser(user);
    if (matchingClients.length === 0) {
      return [];
    }

    const clientById = new Map(matchingClients.map((client) => [client._id.toString(), client]));
    const clientIds = matchingClients.map((client) => client._id);

    const events = await Event.find({ clientId: { $in: clientIds } })
      .sort({ eventDate: -1, createdAt: -1 })
      .lean();

    const now = Date.now();
    const summaries = [];

    for (const event of events) {
      const client = clientById.get(event.clientId.toString());
      const shoots = await Shoot.find(
        buildShootFilterForEvent(event.photographerId, event._id.toString(), event.eventName, client?.name),
        { _id: 1, status: 1, selectionLimit: 1, expiresAt: 1 },
      ).lean();

      const openShoots = shoots.filter(
        (shoot) =>
          shoot.status === 'SELECTION_OPEN' &&
          (!shoot.expiresAt || new Date(shoot.expiresAt).getTime() > now),
      );
      const relevantShoots = openShoots.length > 0 ? openShoots : shoots;
      const relevantShootIds = relevantShoots.map((shoot) => shoot._id);

      const [photoCount, selections] =
        relevantShootIds.length > 0
          ? await Promise.all([
              Photo.countDocuments({ shootId: { $in: relevantShootIds }, uploadStatus: 'UPLOADED' }),
              Selection.find({ shootId: { $in: relevantShootIds } }, { photoIds: 1 }).lean(),
            ])
          : [0, []];

      const selectionLimit = relevantShoots.reduce((sum, shoot) => sum + (shoot.selectionLimit ?? 50), 0);
      const selectedCount = selections.reduce((sum, sel) => sum + (sel.photoIds?.length ?? 0), 0);

      let status:
        | 'UPCOMING'
        | 'DRAFT'
        | 'SELECTION_OPEN'
        | 'SELECTION_SUBMITTED'
        | 'ALBUM_PROOF_READY'
        | 'ALBUM_HARDCOPY_READY'
        | 'HANDOVER_TO_CLIENT'
        | 'APPROVED'
        | 'PAID' = 'UPCOMING';
      if (openShoots.length > 0) {
        status = 'SELECTION_OPEN';
      } else if (shoots.some((shoot) => shoot.status === 'PAID')) {
        status = 'PAID';
      } else if (shoots.some((shoot) => shoot.status === 'HANDOVER_TO_CLIENT')) {
        status = 'HANDOVER_TO_CLIENT';
      } else if (shoots.some((shoot) => shoot.status === 'ALBUM_HARDCOPY_READY')) {
        status = 'ALBUM_HARDCOPY_READY';
      } else if (shoots.some((shoot) => shoot.status === 'ALBUM_PROOF_READY')) {
        status = 'ALBUM_PROOF_READY';
      } else if (shoots.some((shoot) => shoot.status === 'APPROVED')) {
        status = 'APPROVED';
      } else if (shoots.some((shoot) => shoot.status === 'SELECTION_SUBMITTED')) {
        status = 'SELECTION_SUBMITTED';
      } else if (shoots.length > 0) {
        status = 'DRAFT';
      }

      const photographer =
        client?.photographerId && typeof client.photographerId === 'object'
          ? client.photographerId
          : null;

      summaries.push({
        id: event._id.toString(),
        eventName: event.eventName,
        eventDate: event.eventDate,
        eventLocation: event.eventLocation,
        services: event.services ?? [],
        clientName: client?.name,
        studioName: photographer?.studioName || photographer?.fullName || 'Photography Studio',
        photoCount,
        selectionLimit,
        selectedCount,
        selectionOpen: openShoots.length > 0,
        status,
      });
    }

    return summaries;
  });

  fastify.get('/events/:eventId/photos', { preValidation: [fastify.authenticateUser] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    const parsedQuery = paginationSchema.safeParse(request.query);
    if (!objectIdSchema.safeParse(eventId).success || !parsedQuery.success) {
      return reply.code(400).send({
        error: 'Invalid event id or pagination parameters',
        details: parsedQuery.success ? undefined : parsedQuery.error.issues,
      });
    }

    const auth = await findAuthorizedEvent(eventId, request.user as AuthenticatedUser);
    if (auth.status !== 200) {
      return reply.code(auth.status).send({ error: auth.error });
    }
    const { event, clientDoc, studioName } = auth;

    const allShoots = await Shoot.find(
      buildShootFilterForEvent(event.photographerId, event._id.toString(), event.eventName, clientDoc?.name),
      { _id: 1, title: 1, status: 1, selectionLimit: 1, expiresAt: 1 },
    ).lean();

    const now = Date.now();
    const editableShoots = allShoots.filter(
      (shoot) =>
        isEditableSelectionStatus(shoot.status) &&
        (!shoot.expiresAt || new Date(shoot.expiresAt).getTime() > now),
    );
    const openShoots = editableShoots.filter((shoot) => shoot.status === 'SELECTION_OPEN');
    const activeShoots = editableShoots.length > 0 ? editableShoots : allShoots;
    const isSelectionOpen = openShoots.length > 0;
    const canEditSelection = editableShoots.length > 0;
    const selectionLimit = activeShoots.reduce((sum, shoot) => sum + (shoot.selectionLimit ?? 50), 0);

    const shootIds = activeShoots.map((shoot) => shoot._id);
    const shootTitleById = new Map(activeShoots.map((shoot) => [shoot._id.toString(), shoot.title]));

    const { page, limit } = parsedQuery.data;
    const derivedStatus = isSelectionOpen
      ? 'SELECTION_OPEN'
      : editableShoots.length > 0
        ? 'SELECTION_SUBMITTED'
        : activeShoots[0]?.status ?? 'DRAFT';
    const eventSummary = {
      id: event._id.toString(),
      eventName: event.eventName,
      eventDate: event.eventDate,
      clientName: clientDoc?.name,
      studioName,
      status: derivedStatus,
      canEditSelection,
      selectionLimit,
    };

    if (shootIds.length === 0) {
      return {
        event: eventSummary,
        page,
        limit,
        total: 0,
        hasMore: false,
        selectedPhotoIds: [],
        selectedPhotos: [],
        photos: [],
      };
    }

    const filter = { shootId: { $in: shootIds }, uploadStatus: 'UPLOADED' as const };
    const [total, photos, existingSelections] = await Promise.all([
      Photo.countDocuments(filter),
      Photo.find(filter)
        .sort({ sortOrder: 1, createdAt: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Selection.find({ shootId: { $in: shootIds } }, { photoIds: 1 }).lean(),
    ]);

    const selectedIdSet = new Set(
      existingSelections.flatMap((sel) => (sel.photoIds ?? []).map((id) => id.toString())),
    );
    const selectedDocs =
      selectedIdSet.size > 0
        ? await Photo.find(
            {
              _id: { $in: Array.from(selectedIdSet) },
              shootId: { $in: shootIds },
              uploadStatus: 'UPLOADED',
            },
            { _id: 1, fileName: 1 },
          ).lean()
        : [];
    const selectedPhotos = selectedDocs.map((doc) => ({
      photoId: doc._id.toString(),
      fileName: doc.fileName,
    }));

    const signedPhotos = await Promise.all(
      photos.map(async (photo) => {
        const shootIdStr = photo.shootId.toString();
        const photoIdStr = photo._id.toString();
        return {
          id: photoIdStr,
          shootId: shootIdStr,
          shootTitle: shootTitleById.get(shootIdStr),
          fileName: photo.fileName,
          contentType: photo.contentType,
          size: photo.size,
          url: await r2Service.createDownloadUrl(photo.originalKey),
          expiresIn: 300,
          selected: selectedIdSet.has(photoIdStr),
          createdAt: photo.createdAt,
        };
      }),
    );

    return {
      event: eventSummary,
      page,
      limit,
      total,
      hasMore: page * limit < total,
      selectedPhotoIds: selectedPhotos.map((p) => p.photoId),
      selectedPhotos,
      photos: signedPhotos,
    };
  });

  // Save draft/updated selections without changing shoot status or sending notifications.
  fastify.put('/events/:eventId/selections', { preValidation: [fastify.authenticateUser] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    const parsed = saveSelectionsSchema.safeParse(request.body);
    if (!objectIdSchema.safeParse(eventId).success || !parsed.success) {
      return reply.code(400).send({
        error: 'Invalid selection payload',
        details: parsed.success ? undefined : parsed.error.issues,
      });
    }

    const auth = await findAuthorizedEvent(eventId, request.user as AuthenticatedUser);
    if (auth.status !== 200) {
      return reply.code(auth.status).send({ error: auth.error });
    }
    const { event, clientDoc } = auth;

    const allShoots = await Shoot.find(
      buildShootFilterForEvent(event.photographerId, event._id.toString(), event.eventName, clientDoc?.name),
    );
    const now = Date.now();
    const editableShoots = allShoots.filter(
      (shoot) =>
        isEditableSelectionStatus(shoot.status) &&
        (!shoot.expiresAt || shoot.expiresAt.getTime() > now),
    );
    if (editableShoots.length === 0) {
      return reply.code(409).send({ error: 'This gallery is locked or expired and cannot be updated' });
    }

    const uniqueSelections = new Map<string, string>();
    for (const item of parsed.data.selections) {
      uniqueSelections.set(item.photoId, item.fileName);
    }
    const requestedPhotoIds = Array.from(uniqueSelections.keys());

    const editableShootIds = editableShoots.map((shoot) => shoot._id);
    const validPhotos =
      requestedPhotoIds.length > 0
        ? await Photo.find({
            _id: { $in: requestedPhotoIds },
            shootId: { $in: editableShootIds },
            uploadStatus: 'UPLOADED',
          })
            .select('shootId fileName')
            .lean()
        : [];

    if (validPhotos.length !== requestedPhotoIds.length) {
      return reply.code(400).send({ error: 'One or more selected photos are invalid for this gallery' });
    }

    const totalLimit = editableShoots.reduce((sum, shoot) => sum + (shoot.selectionLimit ?? 50), 0);
    if (validPhotos.length > totalLimit) {
      return reply.code(409).send({ error: `Selection limit is ${totalLimit}` });
    }

    const photosByShootId = new Map<string, { id: unknown; fileName: string }[]>();
    for (const photo of validPhotos) {
      const key = photo.shootId.toString();
      const bucket = photosByShootId.get(key) ?? [];
      bucket.push({ id: photo._id, fileName: photo.fileName });
      photosByShootId.set(key, bucket);
    }

    const savedAt = new Date();
    await Promise.all(
      editableShoots.map(async (shoot) => {
        const picked = photosByShootId.get(shoot.id) ?? [];
        await Selection.findOneAndUpdate(
          { shootId: shoot._id },
          {
            $set: {
              photoIds: picked.map((p) => p.id),
              fileNames: picked.map((p) => p.fileName),
            },
          },
          { upsert: true, new: true },
        );
      }),
    );

    const status = editableShoots.some((s) => s.status === 'SELECTION_OPEN')
      ? 'SELECTION_OPEN'
      : 'SELECTION_SUBMITTED';

    return reply.send({
      eventId,
      status,
      selectedCount: validPhotos.length,
      fileNames: validPhotos.map((p) => p.fileName),
      savedAt,
    });
  });

  fastify.post('/events/:eventId/submit', { preValidation: [fastify.authenticateUser] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    const parsed = submitSelectionsSchema.safeParse(request.body);
    if (!objectIdSchema.safeParse(eventId).success || !parsed.success) {
      return reply.code(400).send({
        error: 'Invalid selection submission',
        details: parsed.success ? undefined : parsed.error.issues,
      });
    }

    const auth = await findAuthorizedEvent(eventId, request.user as AuthenticatedUser);
    if (auth.status !== 200) {
      return reply.code(auth.status).send({ error: auth.error });
    }
    const { event, clientDoc } = auth;

    const allShoots = await Shoot.find(
      buildShootFilterForEvent(event.photographerId, event._id.toString(), event.eventName, clientDoc?.name),
    );
    const now = Date.now();
    const editableShoots = allShoots.filter(
      (shoot) =>
        isEditableSelectionStatus(shoot.status) &&
        (!shoot.expiresAt || shoot.expiresAt.getTime() > now),
    );
    if (editableShoots.length === 0) {
      return reply.code(409).send({ error: 'This gallery is locked or expired and cannot be updated' });
    }
    const wasAlreadySubmitted = editableShoots.every((shoot) => shoot.status === 'SELECTION_SUBMITTED');

    const uniqueSelections = new Map<string, string>();
    for (const item of parsed.data.selections) {
      uniqueSelections.set(item.photoId, item.fileName);
    }
    const requestedPhotoIds = Array.from(uniqueSelections.keys());

    const editableShootIds = editableShoots.map((shoot) => shoot._id);
    const validPhotos = await Photo.find({
      _id: { $in: requestedPhotoIds },
      shootId: { $in: editableShootIds },
      uploadStatus: 'UPLOADED',
    })
      .select('shootId fileName')
      .lean();

    if (validPhotos.length !== requestedPhotoIds.length) {
      return reply.code(400).send({ error: 'One or more selected photos are invalid for this gallery' });
    }

    const totalLimit = editableShoots.reduce((sum, shoot) => sum + (shoot.selectionLimit ?? 50), 0);
    if (validPhotos.length > totalLimit) {
      return reply.code(409).send({ error: `Selection limit is ${totalLimit}` });
    }

    const photosByShootId = new Map<string, { id: unknown; fileName: string }[]>();
    for (const photo of validPhotos) {
      const key = photo.shootId.toString();
      const bucket = photosByShootId.get(key) ?? [];
      bucket.push({ id: photo._id, fileName: photo.fileName });
      photosByShootId.set(key, bucket);
    }

    const submittedAt = new Date();
    await Promise.all(
      editableShoots.map(async (shoot) => {
        const picked = photosByShootId.get(shoot.id) ?? [];
        await Selection.findOneAndUpdate(
          { shootId: shoot._id },
          {
            $set: {
              photoIds: picked.map((p) => p.id),
              fileNames: picked.map((p) => p.fileName),
              submittedAt,
            },
          },
          { upsert: true, new: true },
        );
        shoot.status = 'SELECTION_SUBMITTED';
        await shoot.save();
      }),
    );

    const fileNames = validPhotos.map((photo) => photo.fileName);
    const previewList =
      fileNames.length <= 5
        ? fileNames.join(', ')
        : `${fileNames.slice(0, 5).join(', ')} (+${fileNames.length - 5} more)`;

    const photographer = await User.findById(event.photographerId, {
      fullName: 1,
      studioName: 1,
      phoneNumber: 1,
    }).lean();
    const customerPhone = getCustomerPhone(request.user as AuthenticatedUser) || clientDoc?.normalizedPhone || clientDoc?.phoneNumber;
    const eventLabel = event.eventName || clientDoc?.name || 'Event';
    const actionVerb = wasAlreadySubmitted ? 'updated' : 'submitted';
    const actionTitle = wasAlreadySubmitted ? 'Photo Selections Updated' : 'Photo Selections Submitted';

    await Promise.all([
      appNotificationService.notifySafe({
        recipientUserId: event.photographerId,
        recipientRole: 'photographer',
        type: 'SELECTIONS_SUBMITTED',
        title: actionTitle,
        body: `${clientDoc?.name || 'Customer'} ${actionVerb} ${validPhotos.length} photo(s) for "${eventLabel}": ${previewList}`,
        eventId: event._id,
        shootId: editableShoots[0]._id,
      }),
      photographer?.phoneNumber
        ? whatsappService.notifySafe({
            to: photographer.phoneNumber,
            recipientRole: 'photographer',
            eventType: 'SELECTIONS_SUBMITTED',
            photographerId: event.photographerId,
            eventId: event._id,
            shootId: editableShoots[0]._id,
            message: `${clientDoc?.name || 'Customer'} ${actionVerb} ${validPhotos.length} photo(s) for "${eventLabel}": ${previewList}`,
          })
        : Promise.resolve(null),
      clientDoc?.customerUserId
        ? appNotificationService.notifySafe({
            recipientUserId: clientDoc.customerUserId.toString(),
            recipientRole: 'customer',
            type: 'SELECTIONS_SUBMITTED',
            title: wasAlreadySubmitted ? 'Selections Updated' : 'Selections Sent',
            body: `Your ${validPhotos.length} photo(s) for "${eventLabel}" were ${wasAlreadySubmitted ? 'updated with' : 'sent to'} your photographer.`,
            eventId: event._id,
            shootId: editableShoots[0]._id,
          })
        : Promise.resolve(null),
      customerPhone
        ? whatsappService.notifySafe({
            to: customerPhone,
            recipientRole: 'customer',
            eventType: 'SELECTIONS_SUBMITTED',
            photographerId: event.photographerId,
            eventId: event._id,
            shootId: editableShoots[0]._id,
            message: `Your ${validPhotos.length} selected photo(s) for "${eventLabel}" have been ${actionVerb} for ${photographer?.studioName || photographer?.fullName || 'your photographer'}.`,
          })
        : Promise.resolve(null),
    ]);

    return reply.send({
      eventId,
      status: 'SELECTION_SUBMITTED',
      updated: wasAlreadySubmitted,
      selectedCount: validPhotos.length,
      fileNames,
      submittedAt,
    });
  });
};

export default customerRoutes;
