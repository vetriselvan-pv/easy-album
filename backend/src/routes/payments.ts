import { FastifyPluginAsync } from 'fastify';
import { z } from 'zod';
import { Client } from '../models/Client';
import { Event } from '../models/Event';
import { Payment, paymentCashModes, PaymentCashMode } from '../models/Payment';
import { User } from '../models/User';
import { appNotificationService } from '../services/app-notifications';
import { whatsappService } from '../services/whatsapp';
import { photographerScope } from '../utils/rbac';

const objectIdSchema = z.string().regex(/^[\da-f]{24}$/i, 'Invalid id');

const createPaymentSchema = z.object({
  eventId: objectIdSchema,
  amount: z.coerce.number().finite().positive('Amount must be greater than 0'),
  cashMode: z.enum(paymentCashModes),
  paymentDate: z.coerce
    .date()
    .refine((date) => !Number.isNaN(date.getTime()), 'Please enter a valid payment date'),
  notes: z
    .string()
    .trim()
    .max(500, 'Notes must be at most 500 characters')
    .optional()
    .transform((value) => (value ? value : undefined)),
});

function roundCurrency(value: number): number {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function serializePayment(doc: {
  _id: { toString(): string };
  eventId: { toString(): string };
  clientId: { toString(): string };
  amount: number;
  cashMode: PaymentCashMode;
  paymentDate: Date;
  notes?: string;
  createdAt?: Date;
}) {
  return {
    id: doc._id.toString(),
    eventId: doc.eventId.toString(),
    clientId: doc.clientId.toString(),
    amount: roundCurrency(doc.amount),
    cashMode: doc.cashMode,
    paymentDate: doc.paymentDate,
    notes: doc.notes,
    createdAt: doc.createdAt,
  };
}

function buildSummary(feeAmount: number, payments: { amount: number }[]) {
  const safeFee = roundCurrency(Math.max(0, feeAmount || 0));
  const totalPaid = roundCurrency(payments.reduce((sum, item) => sum + (item.amount || 0), 0));
  const pendingAmount = roundCurrency(Math.max(0, safeFee - totalPaid));
  return {
    feeAmount: safeFee,
    totalPaid,
    pendingAmount,
    overpaidAmount: roundCurrency(Math.max(0, totalPaid - safeFee)),
    paymentCount: payments.length,
    isFullyPaid: safeFee > 0 && pendingAmount === 0,
  };
}

async function getEventPaymentDetails(user: unknown, eventId: string) {
  const event = await Event.findOne(photographerScope(user, { _id: eventId }))
    .populate<{
      clientId: {
        _id: { toString(): string };
        name: string;
        phoneNumber?: string;
        normalizedPhone?: string;
        customerUserId?: { toString(): string } | null;
      };
    }>('clientId', 'name phoneNumber normalizedPhone customerUserId')
    .lean();

  if (!event) return null;

  const payments = await Payment.find(photographerScope(user, { eventId }))
    .sort({ paymentDate: -1, createdAt: -1 })
    .lean();

  const clientObj =
    event.clientId && typeof event.clientId === 'object' && 'name' in event.clientId
      ? event.clientId
      : null;

  return {
    event: {
      id: event._id.toString(),
      eventName: event.eventName || clientObj?.name || 'Event',
      eventDate: event.eventDate,
      eventLocation: event.eventLocation,
      eventContact: event.eventContact,
      alternatePhone: event.alternatePhone,
      clientId: clientObj ? clientObj._id.toString() : String(event.clientId),
      clientName: clientObj?.name,
      clientPhone: clientObj?.phoneNumber,
      feeAmount: roundCurrency(event.feeAmount ?? 0),
    },
    summary: buildSummary(event.feeAmount ?? 0, payments),
    payments: payments.map(serializePayment),
    clientDoc: clientObj,
    photographerId: event.photographerId,
  };
}

const paymentRoutes: FastifyPluginAsync = async (fastify) => {
  // GET /api/v1/payments?eventId=<id> — returns filtered event summary & payment history,
  // or all payments for the photographer when eventId is omitted.
  fastify.get('/', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const query = request.query as { eventId?: string };

    if (query.eventId) {
      if (!objectIdSchema.safeParse(query.eventId).success) {
        return reply.code(400).send({ error: 'Invalid event id' });
      }
      const details = await getEventPaymentDetails(request.user, query.eventId);
      if (!details) {
        return reply.code(404).send({ error: 'Event not found' });
      }
      return {
        event: details.event,
        summary: details.summary,
        payments: details.payments,
      };
    }

    const payments = await Payment.find(photographerScope(request.user))
      .sort({ paymentDate: -1, createdAt: -1 })
      .limit(200)
      .lean();

    return {
      totalPaid: roundCurrency(payments.reduce((sum, item) => sum + (item.amount || 0), 0)),
      paymentCount: payments.length,
      payments: payments.map(serializePayment),
    };
  });

  // GET /api/v1/payments/events/:eventId — lookup event fee, balance, and payment history by Event ID.
  fastify.get('/events/:eventId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { eventId } = request.params as { eventId: string };
    if (!objectIdSchema.safeParse(eventId).success) {
      return reply.code(400).send({ error: 'Invalid event id' });
    }

    const details = await getEventPaymentDetails(request.user, eventId);
    if (!details) {
      return reply.code(404).send({ error: 'Event not found' });
    }

    return {
      event: details.event,
      summary: details.summary,
      payments: details.payments,
    };
  });

  // POST /api/v1/payments — record a payment against an event and return updated balance summary.
  fastify.post('/', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const parsed = createPaymentSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: 'Invalid payment data',
        details: parsed.error.issues,
      });
    }

    const event = await Event.findOne(photographerScope(request.user, { _id: parsed.data.eventId })).lean();
    if (!event) {
      return reply.code(404).send({ error: 'Event not found' });
    }

    const paymentAmount = roundCurrency(parsed.data.amount);
    const payment = await Payment.create({
      photographerId: event.photographerId,
      eventId: event._id,
      clientId: event.clientId,
      amount: paymentAmount,
      cashMode: parsed.data.cashMode,
      paymentDate: parsed.data.paymentDate,
      notes: parsed.data.notes,
    });

    const [allPayments, client, photographer] = await Promise.all([
      Payment.find(photographerScope(request.user, { eventId: event._id }), { amount: 1 }).lean(),
      Client.findById(event.clientId, { name: 1, phoneNumber: 1, normalizedPhone: 1, customerUserId: 1 }).lean(),
      User.findById(event.photographerId, { fullName: 1, studioName: 1, phoneNumber: 1 }).lean(),
    ]);

    const summary = buildSummary(event.feeAmount ?? 0, allPayments);
    const eventLabel = event.eventName || client?.name || 'Event';
    const balanceNote =
      summary.pendingAmount > 0 ? `Pending balance: ${summary.pendingAmount}.` : 'Fully paid.';
    const customerPhone = client?.normalizedPhone || client?.phoneNumber;
    const message = `Payment of ${paymentAmount} (${parsed.data.cashMode}) recorded for "${eventLabel}". Total paid: ${summary.totalPaid}. ${balanceNote}`;

    await Promise.all([
      appNotificationService.notifySafe({
        recipientUserId: event.photographerId,
        recipientRole: 'photographer',
        type: 'GALLERY_PAID',
        title: summary.isFullyPaid ? 'Event Fully Paid' : 'Payment Recorded',
        body: message,
        eventId: event._id,
      }),
      photographer?.phoneNumber
        ? whatsappService.notifySafe({
            to: photographer.phoneNumber,
            recipientRole: 'photographer',
            eventType: 'GALLERY_PAID',
            photographerId: event.photographerId,
            eventId: event._id,
            message,
          })
        : Promise.resolve(null),
      client?.customerUserId
        ? appNotificationService.notifySafe({
            recipientUserId: client.customerUserId.toString(),
            recipientRole: 'customer',
            type: 'GALLERY_PAID',
            title: summary.isFullyPaid ? 'Payment Complete' : 'Payment Received',
            body: message,
            eventId: event._id,
          })
        : Promise.resolve(null),
      customerPhone
        ? whatsappService.notifySafe({
            to: customerPhone,
            recipientRole: 'customer',
            eventType: 'GALLERY_PAID',
            photographerId: event.photographerId,
            eventId: event._id,
            message: `Thank you! ${message}`,
          })
        : Promise.resolve(null),
    ]);

    return reply.code(201).send({
      payment: serializePayment(payment),
      summary,
    });
  });

  // DELETE /api/v1/payments/:paymentId — remove a payment record and return updated balance summary.
  fastify.delete('/:paymentId', { preValidation: [fastify.authenticate] }, async (request, reply) => {
    const { paymentId } = request.params as { paymentId: string };
    if (!objectIdSchema.safeParse(paymentId).success) {
      return reply.code(400).send({ error: 'Invalid payment id' });
    }

    const deleted = await Payment.findOneAndDelete(photographerScope(request.user, { _id: paymentId })).lean();
    if (!deleted) {
      return reply.code(404).send({ error: 'Payment record not found' });
    }

    const [event, remainingPayments] = await Promise.all([
      Event.findById(deleted.eventId, { feeAmount: 1 }).lean(),
      Payment.find(photographerScope(request.user, { eventId: deleted.eventId }), { amount: 1 }).lean(),
    ]);

    return reply.send({
      deleted: true,
      summary: buildSummary(event?.feeAmount ?? 0, remainingPayments),
    });
  });
};

export default paymentRoutes;
