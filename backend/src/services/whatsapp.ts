import mongoose from 'mongoose';
import { env } from '../config/env';
import {
  NotificationEventType,
  NotificationLog,
} from '../models/NotificationLog';
import { normalizePhoneNumber } from '../utils/phone';

export function formatWhatsAppRecipient(rawPhone: string): string {
  const digits = normalizePhoneNumber(rawPhone);
  if (digits.length === 10) {
    return `${env.WHATSAPP_DEFAULT_COUNTRY_CODE}${digits}`;
  }
  return digits;
}

export interface SendMessageOptions {
  to: string;
  message: string;
  recipientRole: 'customer' | 'photographer';
  eventType: NotificationEventType;
  photographerId?: mongoose.Types.ObjectId | string;
  eventId?: mongoose.Types.ObjectId | string;
  shootId?: mongoose.Types.ObjectId | string;
}

export interface SendMessageResult {
  delivered: boolean;
  status: 'SENT' | 'LOGGED' | 'FAILED';
  providerMessageId?: string;
  error?: string;
}

async function recordLog(
  options: SendMessageOptions,
  recipientPhone: string,
  result: SendMessageResult,
) {
  try {
    await NotificationLog.create({
      recipientPhone,
      recipientRole: options.recipientRole,
      eventType: options.eventType,
      message: options.message,
      status: result.status,
      providerMessageId: result.providerMessageId,
      error: result.error,
      photographerId: options.photographerId,
      eventId: options.eventId,
      shootId: options.shootId,
    });
  } catch (err) {
    console.warn('[whatsapp] Failed to record notification log:', (err as Error).message);
  }
}

export const whatsappService = {
  isEnabled(): boolean {
    return env.WHATSAPP_ENABLED;
  },

  isConfigured(): boolean {
    return Boolean(
      env.WHATSAPP_ENABLED && env.WHATSAPP_ACCESS_TOKEN && env.WHATSAPP_PHONE_NUMBER_ID,
    );
  },

  async sendTextMessage(options: SendMessageOptions): Promise<SendMessageResult> {
    const recipient = formatWhatsAppRecipient(options.to);
    if (!recipient || recipient.length < 10) {
      return { delivered: false, status: 'FAILED', error: 'Invalid recipient mobile number' };
    }

    if (!this.isConfigured()) {
      console.info(
        `[whatsapp:dev-log] (${options.eventType} -> ${options.recipientRole} ${recipient}): ${options.message}`,
      );
      const logged: SendMessageResult = { delivered: false, status: 'LOGGED' };
      await recordLog(options, recipient, logged);
      return logged;
    }

    const endpoint = `https://graph.facebook.com/${env.WHATSAPP_API_VERSION}/${env.WHATSAPP_PHONE_NUMBER_ID}/messages`;

    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${env.WHATSAPP_ACCESS_TOKEN}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          messaging_product: 'whatsapp',
          recipient_type: 'individual',
          to: recipient,
          type: 'text',
          text: {
            preview_url: true,
            body: options.message,
          },
        }),
      });

      const body = (await response.json().catch(() => ({}))) as {
        messages?: { id?: string }[];
        error?: { message?: string };
      };

      if (!response.ok) {
        const result: SendMessageResult = {
          delivered: false,
          status: 'FAILED',
          error: body.error?.message || `WhatsApp API returned ${response.status}`,
        };
        await recordLog(options, recipient, result);
        return result;
      }

      const result: SendMessageResult = {
        delivered: true,
        status: 'SENT',
        providerMessageId: body.messages?.[0]?.id,
      };
      await recordLog(options, recipient, result);
      return result;
    } catch (error) {
      const result: SendMessageResult = {
        delivered: false,
        status: 'FAILED',
        error: (error as Error).message,
      };
      await recordLog(options, recipient, result);
      return result;
    }
  },

  sendOtp(phoneNumber: string, code: string) {
    return this.sendTextMessage({
      to: phoneNumber,
      recipientRole: 'customer',
      eventType: 'OTP_LOGIN',
      message: `Your Easy Album login OTP is ${code}. It is valid for 5 minutes. Do not share this code with anyone.`,
    });
  },

  // Fire-and-forget safe wrapper so WhatsApp delivery failures never break main API requests.
  async notifySafe(options: SendMessageOptions): Promise<SendMessageResult | null> {
    if (!this.isEnabled() || !options.to) return null;
    try {
      return await this.sendTextMessage(options);
    } catch (error) {
      console.warn('[whatsapp] notifySafe failed:', (error as Error).message);
      return null;
    }
  },

  buildAppUrl(hashPath: string): string {
    const base = env.APP_BASE_URL.replace(/\/+$/, '');
    const path = hashPath.startsWith('/') ? hashPath : `/${hashPath}`;
    return `${base}${path}`;
  },
};
