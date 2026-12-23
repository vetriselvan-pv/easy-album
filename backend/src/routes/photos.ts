import { FastifyPluginAsync } from 'fastify';
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import { r2Service } from '../config/r2';
import { Client } from '../models/Client';
import { Event } from '../models/Event';
import { Photo } from '../models/Photo';
import { Selection } from '../models/Selection';
import { Shoot } from '../models/Shoot';
import { verifyClientShootSession } from '../plugins/client-session';
import { photographerScope } from '../utils/rbac';

const maxFileSize = 50 * 1024 * 1024;
const allowedTypes: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/heic': 'heic',
  'image/heif': 'heif',
  'image/tiff': 'tif',
};
const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const batchSchema = z.object({
  files: z.array(z.object({
    fileName: z.string().trim().min(1).max(255),
    contentType: z.string().refine((value) => Object.hasOwn(allowedTypes, value), 'Unsupported image type'),
    size: z.number().int().positive().max(maxFileSize),
  })).min(1).max(25),
});

const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  limit: z.coerce.number().int().min(1).max(50).default(12),
});

const escapeRegExp = (value: string) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function sanitizeSegment(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

function sanitizePhone(value?: string): string {
  if (!value) return '';
  return value.replace(/[^0-9]+/g, '');
}

function sanitizeFileBase(fileName: string): string {
  const withoutExt = fileName.replace(/\.[^.]+$/, '');
  const clean = sanitizeSegment(withoutExt).slice(0, 60);
  return clean || 'photo';
}

function buildPhotoObjectKey(
  eventName: string,
  clientName: string,
  clientNumber: string,
  fileName: string,
  extension: string,
): string {
  const folderParts = [
    sanitizeSegment(eventName),
    sanitizeSegment(clientName),
    sanitizePhone(clientNumber),
  ].filter(Boolean);
  const folder = folderParts.length > 0 ? folderParts.join('_') : 'uploads';
  const shortId = randomUUID().slice(0, 8);
  const baseName = sanitizeFileBase(fileName);
  return `${folder}/${baseName}_${shortId}.${extension}`;
}

const photoRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/events/:eventId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    const parsedQuery = paginationSchema.safeParse(request.query);
    if (!objectIdSchema.safeParse(eventId).success || !parsedQuery.success) {
      return reply.code(400).send({
        error: 'Invalid event id or pagination parameters',
        details: parsedQuery.success ? undefined : parsedQuery.error.issues,
      });
    }

    const event = await Event.findOne(photographerScope(request.user, { _id: eventId }))
      .populate<{ clientId: { _id: { toString(): string }; name: string } }>('clientId', 'name')
      .lean();
    if (!event) {
      return reply.code(404).send({ error: 'Event not found' });
    }

    const clientName =
      event.clientId && typeof event.clientId === 'object' && 'name' in event.clientId
        ? event.clientId.name
        : undefined;

    // Include legacy shoots created before clientId/eventId linking was added.
    const shootFilter: Record<string, unknown> =
      event.eventName && clientName
        ? {
            photographerId: event.photographerId,
            $or: [
              { eventId },
              {
                eventId: { $exists: false },
                title: new RegExp(`^${escapeRegExp(event.eventName.trim())}$`, 'i'),
                clientName: new RegExp(`^${escapeRegExp(clientName.trim())}$`, 'i'),
              },
              {
                eventId: null,
                title: new RegExp(`^${escapeRegExp(event.eventName.trim())}$`, 'i'),
                clientName: new RegExp(`^${escapeRegExp(clientName.trim())}$`, 'i'),
              },
            ],
          }
        : { photographerId: event.photographerId, eventId };

    const shoots = await Shoot.find(shootFilter, { _id: 1, title: 1 }).lean();
    const shootIds = shoots.map((shoot) => shoot._id);
    const shootTitleById = new Map(shoots.map((shoot) => [shoot._id.toString(), shoot.title]));

    const { page, limit } = parsedQuery.data;
    if (shootIds.length === 0) {
      return {
        event: {
          id: event._id.toString(),
          eventName: event.eventName,
          eventDate: event.eventDate,
          clientName,
        },
        page,
        limit,
        total: 0,
        hasMore: false,
        photos: [],
      };
    }

    const filter = { shootId: { $in: shootIds }, uploadStatus: 'UPLOADED' as const };
    const [total, photos] = await Promise.all([
      Photo.countDocuments(filter),
      Photo.find(filter)
        .sort({ sortOrder: 1, createdAt: 1, _id: 1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
    ]);

    const signedPhotos = await Promise.all(
      photos.map(async (photo) => {
        const shootIdStr = photo.shootId.toString();
        return {
          id: photo._id.toString(),
          shootId: shootIdStr,
          shootTitle: shootTitleById.get(shootIdStr),
          fileName: photo.fileName,
          contentType: photo.contentType,
          size: photo.size,
          url: await r2Service.createDownloadUrl(photo.originalKey),
          expiresIn: 300,
          createdAt: photo.createdAt,
        };
      }),
    );

    return {
      event: {
        id: event._id.toString(),
        eventName: event.eventName,
        eventDate: event.eventDate,
        clientName:
          event.clientId && typeof event.clientId === 'object' && 'name' in event.clientId
            ? event.clientId.name
            : undefined,
      },
      page,
      limit,
      total,
      hasMore: page * limit < total,
      photos: signedPhotos,
    };
  });

  fastify.post('/shoots/:shootId/presign', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    const parsed = batchSchema.safeParse(request.body);
    if (!objectIdSchema.safeParse(shootId).success || !parsed.success) {
      return reply.code(400).send({ error: 'Invalid shoot id or upload batch', details: parsed.success ? undefined : parsed.error.issues });
    }

    const shoot = await Shoot.findOne(photographerScope(request.user, { _id: shootId }));
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    if (shoot.status !== 'DRAFT') return reply.code(409).send({ error: 'Uploads are only allowed while a shoot is in DRAFT' });

    const existingCount = await Photo.countDocuments({ shootId });

    // Resolve event name, client name, and client phone number for the R2 folder path.
    const [eventDoc, clientDoc] = await Promise.all([
      shoot.eventId ? Event.findById(shoot.eventId, { eventName: 1, eventContact: 1 }).lean() : null,
      shoot.clientId
        ? Client.findById(shoot.clientId, { name: 1, phoneNumber: 1 }).lean()
        : Client.findOne({
            photographerId: shoot.photographerId,
            name: new RegExp(`^${escapeRegExp(shoot.clientName.trim())}$`, 'i'),
          })
            .select('name phoneNumber')
            .lean(),
    ]);

    const folderEventName = eventDoc?.eventName || shoot.title;
    const folderClientName = clientDoc?.name || shoot.clientName;
    const folderClientNumber = clientDoc?.phoneNumber || '';

    const pendingPhotos = await Promise.all(parsed.data.files.map((file, index) => {
      const extension = allowedTypes[file.contentType];
      return Photo.create({
        shootId,
        originalKey: buildPhotoObjectKey(
          folderEventName,
          folderClientName,
          folderClientNumber,
          file.fileName,
          extension,
        ),
        fileName: file.fileName,
        contentType: file.contentType,
        size: file.size,
        uploadStatus: 'PENDING',
        sortOrder: existingCount + index,
      });
    }));

    try {
      const uploads = await Promise.all(pendingPhotos.map(async (photo) => ({
        photoId: photo.id,
        fileName: photo.fileName,
        method: 'PUT',
        url: await r2Service.createUploadUrl(photo.originalKey, photo.contentType, photo.size),
        headers: { 'Content-Type': photo.contentType },
        size: photo.size,
        expiresIn: 600,
      })));
      return reply.code(201).send({ uploads });
    } catch (error) {
      await Photo.deleteMany({ _id: { $in: pendingPhotos.map((photo) => photo._id) } });
      throw error;
    }
  });

  fastify.post('/shoots/:shootId/:photoId/confirm', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { shootId, photoId } = request.params as { shootId: string; photoId: string };
    if (![shootId, photoId].every((id) => objectIdSchema.safeParse(id).success)) {
      return reply.code(400).send({ error: 'Invalid shoot or photo id' });
    }
    const shoot = await Shoot.findOne(photographerScope(request.user, { _id: shootId }));
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    const photo = await Photo.findOne({ _id: photoId, shootId, uploadStatus: 'PENDING' });
    if (!photo) return reply.code(404).send({ error: 'Pending photo upload not found' });

    let metadata: { contentLength?: number; contentType?: string };
    try {
      metadata = await r2Service.getObjectMetadata(photo.originalKey);
    } catch (error) {
      const err = error as { name?: string; $metadata?: { httpStatusCode?: number } };
      if (err.name === 'NotFound' || err.name === 'NoSuchKey' || err.$metadata?.httpStatusCode === 404) {
        return reply.code(404).send({ error: 'Uploaded file was not found in storage' });
      }
      throw error;
    }

    const uploadedType = metadata.contentType?.split(';')[0].trim().toLowerCase();
    if (metadata.contentLength !== photo.size || uploadedType !== photo.contentType.toLowerCase()) {
      await Promise.all([r2Service.deleteObject(photo.originalKey), photo.deleteOne()]);
      return reply.code(400).send({ error: 'Uploaded file metadata does not match the authorized upload' });
    }
    photo.uploadStatus = 'UPLOADED';
    await photo.save();
    return reply.send({ photoId: photo.id, status: photo.uploadStatus });
  });

  fastify.get('/client/:shootId/downloads', async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    if (!objectIdSchema.safeParse(shootId).success) return reply.code(400).send({ error: 'Invalid shoot id' });
    if (!(await verifyClientShootSession(fastify, request, shootId))) {
      return reply.code(401).send({ error: 'A valid gallery session is required' });
    }
    const shoot = await Shoot.findById(shootId);
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    if (shoot.status !== 'PAID') return reply.code(403).send({ error: 'Original downloads are available after payment' });

    const selection = await Selection.findOne({ shootId });
    const photos = await Photo.find({
      shootId,
      uploadStatus: 'UPLOADED',
      _id: { $in: selection?.photoIds ?? [] },
    });
    const downloads = await Promise.all(photos.map(async (photo) => ({
      fileName: photo.fileName,
      url: await r2Service.createDownloadUrl(photo.originalKey),
      expiresIn: 300,
    })));
    return { downloads };
  });
};

export default photoRoutes;