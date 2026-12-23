import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { AppNotification } from '../models/AppNotification';
import {
  appNotificationService,
  serializeNotification,
} from '../services/app-notifications';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i);

const notificationRoutes: FastifyPluginAsync = async (fastify) => {
  // List latest 50 notifications and unread count for the authenticated user.
  fastify.get('/', { preValidation: [fastify.authenticateUser] }, async (request) => {
    const userId = (request.user as { userId: string }).userId;
    const [notifications, unreadCount] = await Promise.all([
      AppNotification.find({ recipientUserId: userId })
        .sort({ createdAt: -1 })
        .limit(50)
        .lean(),
      AppNotification.countDocuments({ recipientUserId: userId, readAt: { $exists: false } }),
    ]);

    return {
      unreadCount,
      notifications: notifications.map(serializeNotification),
    };
  });

  // Real-time Server-Sent Events (SSE) stream for browser & extension notifications.
  // Accepts either Authorization: Bearer <jwt> or ?token=<jwt> (for browser EventSource).
  fastify.get('/stream', async (request, reply) => {
    const query = request.query as { token?: string };
    let userId: string | undefined;

    try {
      if (query.token) {
        const claims = fastify.jwt.verify<{ userId?: string }>(query.token);
        userId = claims.userId;
      } else {
        await request.jwtVerify();
        userId = (request.user as { userId?: string }).userId;
      }
    } catch {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    if (!userId) {
      return reply.code(401).send({ error: 'Unauthorized' });
    }

    const origin = request.headers.origin;
    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': typeof origin === 'string' ? origin : '*',
    });
    reply.raw.write(': connected\n\n');

    const unsubscribe = appNotificationService.subscribe(userId, (notification) => {
      reply.raw.write(`event: notification\ndata: ${JSON.stringify(notification)}\n\n`);
    });

    const heartbeat = setInterval(() => {
      reply.raw.write(': ping\n\n');
    }, 25000);

    request.raw.on('close', () => {
      clearInterval(heartbeat);
      unsubscribe();
    });
  });

  // Mark a single notification as read.
  fastify.patch('/:notificationId/read', { preValidation: [fastify.authenticateUser] }, async (request, reply) => {
    const { notificationId } = request.params as { notificationId: string };
    if (!objectIdSchema.safeParse(notificationId).success) {
      return reply.code(400).send({ error: 'Invalid notification id' });
    }

    const userId = (request.user as { userId: string }).userId;
    const updated = await AppNotification.findOneAndUpdate(
      { _id: notificationId, recipientUserId: userId },
      { $set: { readAt: new Date() } },
      { new: true },
    ).lean();

    if (!updated) {
      return reply.code(404).send({ error: 'Notification not found' });
    }

    return serializeNotification(updated);
  });

  // Mark all notifications for the current user as read.
  fastify.post('/read-all', { preValidation: [fastify.authenticateUser] }, async (request) => {
    const userId = (request.user as { userId: string }).userId;
    await AppNotification.updateMany(
      { recipientUserId: userId, readAt: { $exists: false } },
      { $set: { readAt: new Date() } },
    );
    return { unreadCount: 0 };
  });
};

export default notificationRoutes;
