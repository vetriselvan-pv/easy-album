import { FastifyPluginAsync } from "fastify";
import bcrypt from "bcrypt";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { z } from "zod";
import { env } from "../config/env";
import { Client } from "../models/Client";
import { Event } from "../models/Event";
import { OtpCode } from "../models/OtpCode";
import { Shoot } from "../models/Shoot";
import { User } from "../models/User";
import { appNotificationService } from "../services/app-notifications";
import { whatsappService } from "../services/whatsapp";
import {
  isEmailIdentifier,
  isValidPhoneNumber,
  normalizePhoneNumber,
} from "../utils/phone";

const emailSchema = z
  .string()
  .trim()
  .email("Please enter a valid email address")
  .max(254, "Email must be at most 254 characters")
  .transform((value) => value.toLowerCase());

const phoneSchema = z
  .string()
  .trim()
  .refine(isValidPhoneNumber, "Please enter a valid mobile number (10-15 digits)")
  .transform(normalizePhoneNumber);

const registerSchema = z
  .object({
    email: emailSchema.optional(),
    phoneNumber: phoneSchema.optional(),
    password: z
      .string()
      .min(12, "Password must be at least 12 characters")
      .max(128, "Password must be at most 128 characters"),
    fullName: z
      .string()
      .trim()
      .max(120, "Full name must be at most 120 characters")
      .optional()
      .transform((value) => (value ? value : undefined)),
    studioName: z
      .string()
      .trim()
      .max(120, "Studio name must be at most 120 characters")
      .optional()
      .transform((value) => (value ? value : undefined)),
    role: z.enum(["photographer", "customer"]).default("photographer"),
  })
  .refine((data) => Boolean(data.email || data.phoneNumber), {
    message: "Email or mobile number is required",
    path: ["email"],
  });

const loginSchema = z
  .object({
    identifier: z.string().trim().min(1).max(254).optional(),
    email: z.string().trim().min(1).max(254).optional(),
    phoneNumber: z.string().trim().min(1).max(30).optional(),
    password: z.string().min(1, "Password is required").max(128),
  })
  .refine((data) => Boolean(data.identifier || data.email || data.phoneNumber), {
    message: "Email or mobile number is required",
    path: ["identifier"],
  });

const acceptInviteSchema = z.object({
  inviteToken: z.string().trim().min(16, "Invalid invite token").max(200),
  password: z
    .string()
    .min(12, "Password must be at least 12 characters")
    .max(128, "Password must be at most 128 characters"),
  fullName: z
    .string()
    .trim()
    .max(120, "Full name must be at most 120 characters")
    .optional()
    .transform((value) => (value ? value : undefined)),
});

const sendOtpSchema = z.object({
  phoneNumber: phoneSchema,
});

const verifyOtpSchema = z.object({
  phoneNumber: phoneSchema,
  otp: z.string().trim().regex(/^\d{6}$/, "OTP must be a 6-digit code"),
  fullName: z
    .string()
    .trim()
    .max(120)
    .optional()
    .transform((value) => (value ? value : undefined)),
});

const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_RESEND_COOLDOWN_MS = 30 * 1000;
const OTP_MAX_ATTEMPTS = 5;

function hashOtp(phoneNumber: string, code: string): string {
  return createHash("sha256").update(`${phoneNumber}:${code}`).digest("hex");
}

function hashesMatch(expectedHex: string, actualHex: string): boolean {
  const a = Buffer.from(expectedHex, "hex");
  const b = Buffer.from(actualHex, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

const BCRYPT_SALT_ROUNDS = 12;
const TOKEN_EXPIRES_IN = "7d";

function hashInviteToken(token: string): string {
  return createHash("sha256").update(token).digest("hex");
}

function signUserToken(
  fastify: { jwt: { sign: (payload: object, options: { expiresIn: string }) => string } },
  user: {
    id: string;
    email?: string;
    phoneNumber?: string;
    role?: string;
  },
) {
  const userRole = user.role ?? "photographer";
  return fastify.jwt.sign(
    {
      userId: user.id,
      email: user.email,
      phoneNumber: user.phoneNumber,
      scope: userRole,
      role: userRole,
    },
    { expiresIn: TOKEN_EXPIRES_IN },
  );
}

const setPasswordFromInviteSchema = z.object({
  inviteToken: z.string().trim().min(16, "Invalid invite token").max(200),
  defaultPassword: z.string().min(1, "Default password is required").max(128),
  newPassword: z
    .string()
    .min(12, "New password must be at least 12 characters")
    .max(128, "New password must be at most 128 characters"),
  fullName: z
    .string()
    .trim()
    .max(120, "Full name must be at most 120 characters")
    .optional()
    .transform((value) => (value ? value : undefined)),
});

const setPasswordFromJoinSchema = z.object({
  joinToken: z.string().trim().min(16, "Invalid join token").max(200),
  defaultPassword: z.string().min(1, "Default password is required").max(128),
  newPassword: z
    .string()
    .min(12, "New password must be at least 12 characters")
    .max(128, "New password must be at most 128 characters"),
  fullName: z
    .string()
    .trim()
    .max(120, "Full name must be at most 120 characters")
    .optional()
    .transform((value) => (value ? value : undefined)),
});

async function findUserByClientContact(normalizedPhone?: string, email?: string, selectPassword = false) {
  const applySelect = <T,>(query: any): Promise<T> =>
    selectPassword ? query.select("+passwordHash") : query;

  if (normalizedPhone) {
    const byPhone = await applySelect<any>(User.findOne({ phoneNumber: normalizedPhone }));
    if (byPhone) return byPhone;
  }
  if (email) {
    const byEmail = await applySelect<any>(User.findOne({ email: email.toLowerCase() }));
    if (byEmail) return byEmail;
  }
  return null;
}

function serializeUser(user: {
  id: string;
  email?: string;
  phoneNumber?: string;
  fullName?: string;
  studioName?: string;
  role?: string;
  mustChangePassword?: boolean;
}) {
  return {
    id: user.id,
    email: user.email,
    phoneNumber: user.phoneNumber,
    fullName: user.fullName,
    studioName: user.studioName,
    role: user.role ?? "photographer",
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

const authRoutes: FastifyPluginAsync = async (fastify) => {
  fastify.post("/register", async (request, reply) => {
    try {
      const parsed = registerSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid registration data",
          details: parsed.error.issues,
        });
      }
      const { email, phoneNumber, password, fullName, studioName, role } = parsed.data;

      if (email) {
        const existingEmail = await User.findOne({ email });
        if (existingEmail) {
          return reply.code(409).send({ error: "Email already in use" });
        }
      }

      if (phoneNumber) {
        const existingPhone = await User.findOne({ phoneNumber });
        if (existingPhone) {
          return reply.code(409).send({ error: "Mobile number already in use" });
        }
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);

      const newUser = new User({
        email,
        phoneNumber,
        fullName,
        studioName,
        passwordHash,
        role,
      });

      await newUser.save();

      const token = signUserToken(fastify, newUser);

      return reply.code(201).send({
        message: "User registered successfully",
        token,
        user: serializeUser(newUser),
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return reply.code(409).send({ error: "Email or mobile number already in use" });
      }
      fastify.log.error(error);
      return reply.code(500).send({ error: "Internal server error" });
    }
  });

  fastify.post("/login", async (request, reply) => {
    try {
      const parsed = loginSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid login data",
          details: parsed.error.issues,
        });
      }

      const rawIdentifier =
        parsed.data.identifier ?? parsed.data.email ?? parsed.data.phoneNumber ?? "";
      const password = parsed.data.password;

      let query: Record<string, string>;
      if (isEmailIdentifier(rawIdentifier)) {
        const emailParsed = emailSchema.safeParse(rawIdentifier);
        if (!emailParsed.success) {
          return reply.code(400).send({ error: "Please enter a valid email address" });
        }
        query = { email: emailParsed.data };
      } else {
        const phoneParsed = phoneSchema.safeParse(rawIdentifier);
        if (!phoneParsed.success) {
          return reply
            .code(400)
            .send({ error: "Please enter a valid email address or mobile number" });
        }
        query = { phoneNumber: phoneParsed.data };
      }

      // passwordHash has select: false on the schema, so explicitly request it for verification.
      const user = await User.findOne(query).select("+passwordHash");
      if (!user || !user.passwordHash) {
        return reply.code(401).send({ error: "Invalid credentials" });
      }

      const isMatch = await bcrypt.compare(password, user.passwordHash);
      if (!isMatch) {
        return reply.code(401).send({ error: "Invalid credentials" });
      }

      const token = signUserToken(fastify, user);

      return reply.send({
        message: "Login successful",
        token,
        user: serializeUser(user),
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: "Internal server error" });
    }
  });

  // Send a 6-digit WhatsApp OTP for passwordless client/customer login.
  fastify.post("/whatsapp/send-otp", async (request, reply) => {
    const parsed = sendOtpSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid mobile number",
        details: parsed.error.issues,
      });
    }

    const { phoneNumber } = parsed.data;
    const now = new Date();

    const latestOtp = await OtpCode.findOne({
      phoneNumber,
      purpose: "LOGIN",
      consumedAt: { $exists: false },
      expiresAt: { $gt: now },
    }).sort({ createdAt: -1 });

    if (latestOtp && latestOtp.resendAfter.getTime() > now.getTime()) {
      const waitSeconds = Math.ceil((latestOtp.resendAfter.getTime() - now.getTime()) / 1000);
      return reply.code(429).send({
        error: `Please wait ${waitSeconds}s before requesting another OTP`,
      });
    }

    const code = String(randomInt(100000, 1000000));
    const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
    const resendAfter = new Date(now.getTime() + OTP_RESEND_COOLDOWN_MS);

    await OtpCode.create({
      phoneNumber,
      purpose: "LOGIN",
      codeHash: hashOtp(phoneNumber, code),
      attempts: 0,
      resendAfter,
      expiresAt,
    });

    const delivery = await whatsappService.sendOtp(phoneNumber, code);

    const response: Record<string, unknown> = {
      message: delivery.delivered
        ? "OTP sent on WhatsApp"
        : "OTP generated (WhatsApp provider not enabled yet)",
      phoneNumber,
      expiresIn: Math.floor(OTP_TTL_MS / 1000),
      resendIn: Math.floor(OTP_RESEND_COOLDOWN_MS / 1000),
      delivered: delivery.delivered,
    };

    // Only expose devOtp outside production when live WhatsApp API is disabled.
    if (!whatsappService.isConfigured() && env.NODE_ENV !== "production") {
      response["devOtp"] = code;
    }

    return reply.send(response);
  });

  // Verify a 6-digit WhatsApp OTP, auto-create/link customer account, and issue JWT.
  fastify.post("/whatsapp/verify-otp", async (request, reply) => {
    const parsed = verifyOtpSchema.safeParse(request.body);
    if (!parsed.success) {
      return reply.code(400).send({
        error: "Invalid OTP verification data",
        details: parsed.error.issues,
      });
    }

    const { phoneNumber, otp, fullName } = parsed.data;
    const now = new Date();

    const otpDoc = await OtpCode.findOne({
      phoneNumber,
      purpose: "LOGIN",
      consumedAt: { $exists: false },
      expiresAt: { $gt: now },
    }).sort({ createdAt: -1 });

    if (!otpDoc) {
      return reply.code(401).send({ error: "OTP expired or not found. Please request a new code." });
    }

    if (otpDoc.attempts >= OTP_MAX_ATTEMPTS) {
      otpDoc.consumedAt = now;
      await otpDoc.save();
      return reply.code(429).send({ error: "Too many failed attempts. Please request a new OTP." });
    }

    const actualHash = hashOtp(phoneNumber, otp);
    if (!hashesMatch(otpDoc.codeHash, actualHash)) {
      otpDoc.attempts += 1;
      await otpDoc.save();
      const remaining = Math.max(0, OTP_MAX_ATTEMPTS - otpDoc.attempts);
      return reply.code(401).send({
        error: remaining > 0 ? `Invalid OTP. ${remaining} attempt(s) left.` : "Too many failed attempts. Please request a new OTP.",
      });
    }

    otpDoc.consumedAt = now;
    await otpDoc.save();

    let user = await User.findOne({ phoneNumber });
    if (!user) {
      const matchingClient = await Client.findOne({ normalizedPhone: phoneNumber })
        .select("name")
        .lean();
      const randomPasswordHash = await bcrypt.hash(randomBytes(24).toString("base64url"), BCRYPT_SALT_ROUNDS);
      user = await User.create({
        phoneNumber,
        phoneVerified: true,
        fullName: fullName || matchingClient?.name,
        passwordHash: randomPasswordHash,
        role: "customer",
      });
    } else if (!user.phoneVerified) {
      user.phoneVerified = true;
      await user.save();
    }

    // Because the mobile number is now OTP-verified, safely link any unlinked client records across studios.
    if (user.role === "customer") {
      await Client.updateMany(
        {
          normalizedPhone: phoneNumber,
          $or: [{ customerUserId: { $exists: false } }, { customerUserId: null }],
        },
        { $set: { customerUserId: user._id, loginEnabled: true } },
      );
    }

    const token = signUserToken(fastify, user);

    return reply.send({
      message: "WhatsApp OTP verified successfully",
      token,
      user: serializeUser(user),
    });
  });

  // Public event join-link preview (shows safe summary + masked phone hint).
  fastify.get("/join/:joinToken", async (request, reply) => {
    const { joinToken } = request.params as { joinToken: string };
    if (!joinToken || joinToken.length < 16) {
      return reply.code(400).send({ error: "Invalid join link" });
    }

    const tokenHash = hashInviteToken(joinToken);
    const event = await Event.findOne({
      joinTokenHash: tokenHash,
      joinExpiresAt: { $gt: new Date() },
    })
      .select("+joinTokenHash +joinExpiresAt")
      .populate<{ photographerId: { fullName?: string; studioName?: string } }>(
        "photographerId",
        "fullName studioName",
      )
      .populate<{
        clientId: { name: string; email?: string; phoneNumber?: string; normalizedPhone?: string };
      }>(
        "clientId",
        "name email phoneNumber normalizedPhone",
      )
      .lean();

    if (!event) {
      return reply.code(404).send({ error: "Join link is invalid or has expired" });
    }

    const photographer =
      event.photographerId && typeof event.photographerId === "object"
        ? event.photographerId
        : null;
    const client =
      event.clientId && typeof event.clientId === "object" ? event.clientId : null;

    const normalizedPhone =
      client?.normalizedPhone ||
      (client?.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : "");
    const phoneHint = normalizedPhone ? `••••${normalizedPhone.slice(-4)}` : undefined;
    const matchingUser =
      normalizedPhone || client?.email
        ? await findUserByClientContact(normalizedPhone || undefined, client?.email)
        : null;
    const mustChangePassword = Boolean(matchingUser?.mustChangePassword);
    const existingAccount = Boolean(matchingUser && !mustChangePassword);

    return {
      eventId: event._id.toString(),
      eventName: event.eventName || client?.name || "Event Gallery",
      eventDate: event.eventDate,
      eventLocation: event.eventLocation,
      studioName: photographer?.studioName || photographer?.fullName || "Photography Studio",
      clientName: client?.name,
      phoneHint,
      requiresPhoneMatch: Boolean(normalizedPhone),
      existingAccount,
      mustChangePassword,
      expiresAt: event.joinExpiresAt,
    };
  });

  // Set permanent password using photographer-shared temporary password on an event join link.
  fastify.post("/join/set-password", async (request, reply) => {
    try {
      const parsed = setPasswordFromJoinSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid password setup data",
          details: parsed.error.issues,
        });
      }

      const { joinToken, defaultPassword, newPassword, fullName } = parsed.data;
      const tokenHash = hashInviteToken(joinToken);
      const event = await Event.findOne({
        joinTokenHash: tokenHash,
        joinExpiresAt: { $gt: new Date() },
      }).select("+joinTokenHash +joinExpiresAt");

      if (!event) {
        return reply.code(404).send({ error: "Join link is invalid or has expired" });
      }

      const client = await Client.findOne({
        _id: event.clientId,
        photographerId: event.photographerId,
      });
      if (!client) {
        return reply.code(404).send({ error: "Client record for this event was not found" });
      }

      const normalizedPhone =
        client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : "");
      const user = await findUserByClientContact(normalizedPhone || undefined, client.email, true);
      if (!user || !user.passwordHash) {
        return reply.code(404).send({ error: "Customer account not found for this join link" });
      }

      const matchesDefault = await bcrypt.compare(defaultPassword, user.passwordHash);
      if (!matchesDefault) {
        return reply.code(401).send({
          error: "Incorrect default password. Please check the temporary password shared by your photographer.",
        });
      }

      if (client.customerUserId && client.customerUserId.toString() !== user._id.toString()) {
        return reply.code(409).send({
          error: "This event is already linked to another customer account.",
        });
      }

      user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
      user.mustChangePassword = false;
      user.phoneVerified = true;
      if (fullName) user.fullName = fullName;
      await user.save();

      client.customerUserId = user._id;
      client.loginEnabled = true;
      if (normalizedPhone) client.normalizedPhone = normalizedPhone;
      await client.save();

      const [photographer, openShootExists] = await Promise.all([
        User.findById(event.photographerId, { fullName: 1, studioName: 1, phoneNumber: 1 }).lean(),
        Shoot.exists({
          photographerId: event.photographerId,
          eventId: event._id,
          status: "SELECTION_OPEN",
        }),
      ]);

      await Promise.all([
        appNotificationService.notifySafe({
          recipientUserId: event.photographerId,
          recipientRole: "photographer",
          type: "CUSTOMER_JOINED_EVENT",
          title: "Customer Joined Event",
          body: `${client.name} set their password and joined "${event.eventName || "Event"}".`,
          eventId: event._id,
        }),
        photographer?.phoneNumber
          ? whatsappService.notifySafe({
              to: photographer.phoneNumber,
              recipientRole: "photographer",
              eventType: "CUSTOMER_JOINED_EVENT",
              photographerId: event.photographerId,
              eventId: event._id,
              message: `${client.name} has activated their account and joined the "${event.eventName || "Event"}" gallery.`,
            })
          : Promise.resolve(null),
      ]);

      const token = signUserToken(fastify, user);

      return reply.send({
        message: "Password updated and joined event",
        token,
        user: serializeUser(user),
        eventId: event.id,
        eventName: event.eventName || client.name,
        studioName: photographer?.studioName || photographer?.fullName || "Photography Studio",
        selectionOpen: Boolean(openShootExists),
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: "Internal server error" });
    }
  });

  // Public invite lookup so /invite/:token can display studio name and whether to login, set password, or activate.
  fastify.get("/invite/:inviteToken", async (request, reply) => {
    const { inviteToken } = request.params as { inviteToken: string };
    if (!inviteToken || inviteToken.length < 16) {
      return reply.code(400).send({ error: "Invalid invite token" });
    }

    const tokenHash = hashInviteToken(inviteToken);
    const client = await Client.findOne({
      inviteTokenHash: tokenHash,
      inviteExpiresAt: { $gt: new Date() },
    })
      .select("+inviteTokenHash +inviteExpiresAt")
      .populate<{ photographerId: { fullName?: string; studioName?: string } }>(
        "photographerId",
        "fullName studioName",
      )
      .populate<{
        inviteEventId?: { _id: { toString(): string }; eventName?: string; eventDate?: Date; eventLocation?: string };
      }>("inviteEventId", "eventName eventDate eventLocation")
      .lean();

    if (!client) {
      return reply.code(404).send({ error: "Invite link is invalid or has expired" });
    }

    const normalizedPhone = client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : "");
    const existingUser =
      normalizedPhone || client.email
        ? await findUserByClientContact(normalizedPhone || undefined, client.email)
        : null;

    const photographer =
      client.photographerId && typeof client.photographerId === "object"
        ? client.photographerId
        : null;
    const inviteEvent =
      client.inviteEventId && typeof client.inviteEventId === "object" && "eventLocation" in client.inviteEventId
        ? client.inviteEventId
        : null;

    const mustChangePassword = Boolean(existingUser?.mustChangePassword);
    const existingAccount = Boolean(existingUser && !mustChangePassword);

    return {
      clientName: client.name,
      phoneNumber: client.phoneNumber,
      email: client.email,
      studioName: photographer?.studioName || photographer?.fullName || "Photography Studio",
      existingAccount,
      mustChangePassword,
      hasAccount: Boolean(existingUser),
      event: inviteEvent
        ? {
            id: inviteEvent._id.toString(),
            eventName: inviteEvent.eventName || "Event Gallery",
            eventDate: inviteEvent.eventDate,
            eventLocation: inviteEvent.eventLocation,
          }
        : undefined,
      expiresAt: client.inviteExpiresAt,
    };
  });

  // New client created with a default password verifies it here, sets their own password, and joins the studio/event.
  fastify.post("/invite/set-password", async (request, reply) => {
    try {
      const parsed = setPasswordFromInviteSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid password setup data",
          details: parsed.error.issues,
        });
      }

      const { inviteToken, defaultPassword, newPassword, fullName } = parsed.data;
      const tokenHash = hashInviteToken(inviteToken);
      const client = await Client.findOne({
        inviteTokenHash: tokenHash,
        inviteExpiresAt: { $gt: new Date() },
      }).select("+inviteTokenHash +inviteExpiresAt");

      if (!client) {
        return reply.code(404).send({ error: "Invite link is invalid or has expired" });
      }

      const normalizedPhone =
        client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : "");
      const user = await findUserByClientContact(normalizedPhone || undefined, client.email, true);
      if (!user || !user.passwordHash) {
        return reply.code(404).send({ error: "Customer account not found for this invite link" });
      }

      const matchesDefault = await bcrypt.compare(defaultPassword, user.passwordHash);
      if (!matchesDefault) {
        return reply.code(401).send({
          error: "Incorrect default password. Please check the temporary password shared by your photographer.",
        });
      }

      if (client.customerUserId && client.customerUserId.toString() !== user._id.toString()) {
        return reply.code(409).send({
          error: "This invite link is already linked to another customer account.",
        });
      }

      user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_SALT_ROUNDS);
      user.mustChangePassword = false;
      user.phoneVerified = true;
      if (fullName) user.fullName = fullName;
      await user.save();

      const eventId = client.inviteEventId;
      client.customerUserId = user._id;
      client.loginEnabled = true;
      if (normalizedPhone) client.normalizedPhone = normalizedPhone;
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
              status: "SELECTION_OPEN",
            })
          : Promise.resolve(null),
      ]);

      const eventLabel = linkedEvent?.eventName || "gallery";
      await Promise.all([
        appNotificationService.notifySafe({
          recipientUserId: client.photographerId,
          recipientRole: "photographer",
          type: "CUSTOMER_JOINED_EVENT",
          title: eventId ? "Customer Joined Event" : "Client Activated Account",
          body: `${client.name} set their password and joined ${eventId ? `"${eventLabel}"` : "your studio"}.`,
          eventId: eventId ?? undefined,
        }),
        photographer?.phoneNumber
          ? whatsappService.notifySafe({
              to: photographer.phoneNumber,
              recipientRole: "photographer",
              eventType: "CUSTOMER_JOINED_EVENT",
              photographerId: client.photographerId,
              eventId: eventId ?? undefined,
              message: `${client.name} has set their password and joined ${eventId ? `"${eventLabel}"` : "your studio"}.`,
            })
          : Promise.resolve(null),
      ]);

      const token = signUserToken(fastify, user);

      return reply.send({
        message: "Password updated and gallery linked",
        token,
        user: serializeUser(user),
        eventId: eventId?.toString(),
        selectionOpen: Boolean(openShootExists),
        studioName: photographer?.studioName || photographer?.fullName || "Photography Studio",
      });
    } catch (error) {
      fastify.log.error(error);
      return reply.code(500).send({ error: "Internal server error" });
    }
  });

  // New customer claims an invite link by setting a password; their mobile number becomes their login.
  fastify.post("/accept-invite", async (request, reply) => {
    try {
      const parsed = acceptInviteSchema.safeParse(request.body);
      if (!parsed.success) {
        return reply.code(400).send({
          error: "Invalid invite activation data",
          details: parsed.error.issues,
        });
      }

      const { inviteToken, password, fullName } = parsed.data;
      const tokenHash = hashInviteToken(inviteToken);
      const client = await Client.findOne({
        inviteTokenHash: tokenHash,
        inviteExpiresAt: { $gt: new Date() },
      }).select("+inviteTokenHash +inviteExpiresAt");

      if (!client) {
        return reply.code(404).send({ error: "Invite link is invalid or has expired" });
      }

      const normalizedPhone = client.normalizedPhone || (client.phoneNumber ? normalizePhoneNumber(client.phoneNumber) : "");
      if (!normalizedPhone || normalizedPhone.length < 10) {
        return reply.code(400).send({ error: "This invite is missing a valid mobile number" });
      }

      const existingUser = await User.findOne({ phoneNumber: normalizedPhone });
      if (existingUser) {
        return reply.code(409).send({
          error: "An account already exists for this mobile number. Please sign in to link this gallery.",
          existingAccount: true,
        });
      }

      const passwordHash = await bcrypt.hash(password, BCRYPT_SALT_ROUNDS);
      const newUser = new User({
        phoneNumber: normalizedPhone,
        phoneVerified: true,
        fullName: fullName || client.name,
        passwordHash,
        role: "customer",
      });
      await newUser.save();

      client.customerUserId = newUser._id;
      client.loginEnabled = true;
      client.normalizedPhone = normalizedPhone;
      client.inviteTokenHash = undefined;
      client.inviteExpiresAt = undefined;
      await client.save();

      const token = signUserToken(fastify, newUser);

      return reply.code(201).send({
        message: "Customer account created and gallery linked",
        token,
        user: serializeUser(newUser),
      });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return reply.code(409).send({
          error: "An account already exists for this mobile number. Please sign in to link this gallery.",
          existingAccount: true,
        });
      }
      fastify.log.error(error);
      return reply.code(500).send({ error: "Internal server error" });
    }
  });
};

export default authRoutes;
