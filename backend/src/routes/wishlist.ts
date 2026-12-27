import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { Photo } from '../models/Photo';
import { Selection } from '../models/Selection';
import { Shoot } from '../models/Shoot';
import { User } from '../models/User';
import { verifyClientShootSession } from '../plugins/client-session';
import { whatsappService } from '../services/whatsapp';
import { appNotificationService } from '../services/app-notifications';
import { photographerScope } from '../utils/rbac';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);
const isEditableStatus = (status: string) =>
  status === 'SELECTION_OPEN' || status === 'SELECTION_SUBMITTED';

const wishlistRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.get('/client/:shootId', async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    if (!objectIdSchema.safeParse(shootId).success) return reply.code(400).send({ error: 'Invalid shoot id' });
    if (!(await verifyClientShootSession(fastify, request, shootId))) {
      return reply.code(401).send({ error: 'A valid gallery session is required' });
    }
    const selection = await Selection.findOne({ shootId });
    return { shootId, photoIds: (selection?.photoIds ?? []).map(String) };
  });

  fastify.put('/client/:shootId/:photoId', async (request, reply) => {
    const { shootId, photoId } = request.params as { shootId: string; photoId: string };
    const parsed = z.object({ selected: z.boolean() }).safeParse(request.body);
    if (![shootId, photoId].every((id) => objectIdSchema.safeParse(id).success) || !parsed.success) {
      return reply.code(400).send({ error: 'Invalid selection request' });
    }
    if (!(await verifyClientShootSession(fastify, request, shootId))) {
      return reply.code(401).send({ error: 'A valid gallery session is required' });
    }

    const shoot = await Shoot.findById(shootId);
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    if (!isEditableStatus(shoot.status) || shoot.expiresAt.getTime() <= Date.now()) {
      return reply.code(409).send({ error: 'Selection is closed or expired' });
    }
    const photo = await Photo.exists({ _id: photoId, shootId, uploadStatus: 'UPLOADED' });
    if (!photo) return reply.code(404).send({ error: 'Photo not found' });

    let selection = await Selection.findOne({ shootId });
    if (!selection) selection = await Selection.create({ shootId, photoIds: [] });
    const currentlySelected = selection.photoIds.some((id) => id.toString() === photoId);
    if (parsed.data.selected && !currentlySelected) {
      if (selection.photoIds.length >= shoot.selectionLimit) {
        return reply.code(409).send({ error: `Selection limit is ${shoot.selectionLimit}` });
      }
      selection.photoIds.push(photoId as never);
    } else if (!parsed.data.selected && currentlySelected) {
      selection.photoIds = selection.photoIds.filter((id) => id.toString() !== photoId);
    }
    await selection.save();
    return { photoIds: selection.photoIds.map(String), count: selection.photoIds.length, limit: shoot.selectionLimit };
  });

  fastify.post('/client/:shootId/submit', async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    if (!objectIdSchema.safeParse(shootId).success) return reply.code(400).send({ error: 'Invalid shoot id' });
    if (!(await verifyClientShootSession(fastify, request, shootId))) {
      return reply.code(401).send({ error: 'A valid gallery session is required' });
    }
    const shoot = await Shoot.findById(shootId);
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    if (!isEditableStatus(shoot.status) || shoot.expiresAt.getTime() <= Date.now()) {
      return reply.code(409).send({ error: 'Selection is already closed or expired' });
    }
    const wasAlreadySubmitted = shoot.status === 'SELECTION_SUBMITTED';
    shoot.status = 'SELECTION_SUBMITTED';
    await shoot.save();
    const selection = await Selection.findOne({ shootId });
    const selectedCount = selection?.photoIds.length ?? 0;
    const actionVerb = wasAlreadySubmitted ? 'updated' : 'submitted';
    const actionTitle = wasAlreadySubmitted ? 'Photo Selections Updated' : 'Photo Selections Submitted';

    const photographer = await User.findById(shoot.photographerId, { phoneNumber: 1 }).lean();
    await Promise.all([
      appNotificationService.notifySafe({
        recipientUserId: shoot.photographerId,
        recipientRole: 'photographer',
        type: 'SELECTIONS_SUBMITTED',
        title: actionTitle,
        body: `${shoot.clientName} ${actionVerb} ${selectedCount} photo(s) for "${shoot.title}".`,
        eventId: shoot.eventId,
        shootId: shoot._id,
      }),
      photographer?.phoneNumber
        ? whatsappService.notifySafe({
            to: photographer.phoneNumber,
            recipientRole: 'photographer',
            eventType: 'SELECTIONS_SUBMITTED',
            photographerId: shoot.photographerId,
            eventId: shoot.eventId,
            shootId: shoot._id,
            message: `${shoot.clientName} ${actionVerb} ${selectedCount} photo(s) for "${shoot.title}".`,
          })
        : Promise.resolve(null),
    ]);

    return { status: shoot.status, selectedCount, updated: wasAlreadySubmitted };
  });

  fastify.get('/shoots/:shootId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { shootId } = request.params as { shootId: string };
    if (!objectIdSchema.safeParse(shootId).success) return reply.code(400).send({ error: 'Invalid shoot id' });
    const shoot = await Shoot.findOne(photographerScope(request.user, { _id: shootId }));
    if (!shoot) return reply.code(404).send({ error: 'Shoot not found' });
    const selection = await Selection.findOne({ shootId });
    const photos = await Photo.find({
      _id: { $in: selection?.photoIds ?? [] },
      shootId,
      uploadStatus: 'UPLOADED',
    })
      .select('fileName')
      .sort({ sortOrder: 1, createdAt: 1, fileName: 1 });
    return {
      shootId,
      photoIds: photos.map((photo) => photo.id),
      filenames: photos.map((photo) => photo.fileName),
      csv: ['filename', ...photos.map((photo) => `"${photo.fileName.replaceAll('"', '""')}"`)].join('\n'),
    };
  });
};

export default wishlistRoutes;