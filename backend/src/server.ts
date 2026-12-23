import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import { connectDB } from "./config/db";
import { env } from "./config/env";

// Route imports
import authRoutes from "./routes/auth";
import galleryRoutes from "./routes/galleries";
import photoRoutes from "./routes/photos";
import wishlistRoutes from "./routes/wishlist";
import clientRoutes from "./routes/clients";
import eventRoutes from "./routes/events";
import customerRoutes from "./routes/customer";
import adminRoutes from "./routes/admin";
import notificationRoutes from "./routes/notifications";
import paymentRoutes from "./routes/payments";

const server = Fastify({
  logger: true,
});

// Define fastify type extension for authentication
declare module "fastify" {
  export interface FastifyInstance {
    authenticate: any;
    authenticateUser: any;
    authenticateSuperAdmin: any;
  }
}

// Register Plugins
const registerPlugins = async () => {
  // CORS configuration
  await server.register(cors, {
    origin: "*", // Configure this appropriately for production
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  });

  // JWT configuration
  await server.register(jwt, {
    secret: env.JWT_SECRET,
  });

  // JWT Authentication decorator for any logged-in user (photographer or customer)
  server.decorate("authenticateUser", async function (request: any, reply: any) {
    try {
      await request.jwtVerify();
      if (!(request.user as { userId?: string }).userId) {
        return reply.code(403).send({ error: "User authentication is required" });
      }
    } catch (err) {
      return reply.send(err);
    }
  });

  // JWT Authentication decorator for photographers and super admins
  server.decorate("authenticate", async function (request: any, reply: any) {
    try {
      await request.jwtVerify();
      const claims = request.user as { userId?: string; role?: string; scope?: string };
      if (!claims.userId) {
        return reply.code(403).send({ error: "Photographer authentication is required" });
      }
      const role = claims.role ?? claims.scope;
      if (role !== "photographer" && role !== "super_admin") {
        return reply.code(403).send({ error: "Photographer access is required" });
      }
    } catch (err) {
      return reply.send(err);
    }
  });

  // JWT Authentication decorator strictly for super admins
  server.decorate("authenticateSuperAdmin", async function (request: any, reply: any) {
    try {
      await request.jwtVerify();
      const claims = request.user as { userId?: string; role?: string; scope?: string };
      const role = claims.role ?? claims.scope;
      if (!claims.userId || role !== "super_admin") {
        return reply.code(403).send({ error: "Super admin access is required" });
      }
    } catch (err) {
      return reply.send(err);
    }
  });
};

// Main execution function
const start = async () => {
  try {
    // 1. Connect to Database
    await connectDB();

    // 2. Register Plugins
    await registerPlugins();

    // Register health checks and API routes.
    server.get("/health", async () => {
      return { status: "ok", timestamp: new Date().toISOString() };
    });

    server.get("/", () => {
      return { message: "Welcome to Easy Album API" };
    });

    await server.register(authRoutes, { prefix: "/api/v1/auth" });
    await server.register(galleryRoutes, { prefix: "/api/v1/shoots" });
    await server.register(photoRoutes, { prefix: "/api/v1/photos" });
    await server.register(wishlistRoutes, { prefix: "/api/v1/selections" });
    await server.register(clientRoutes, { prefix: "/api/v1/clients" });
    await server.register(eventRoutes, { prefix: "/api/v1/events" });
    await server.register(customerRoutes, { prefix: "/api/v1/customer" });
    await server.register(adminRoutes, { prefix: "/api/v1/admin" });
    await server.register(notificationRoutes, { prefix: "/api/v1/notifications" });
    await server.register(paymentRoutes, { prefix: "/api/v1/payments" });

    // 4. Start Server
    const port = env.PORT;
    await server.listen({ port, host: "0.0.0.0" });

    server.log.info(`Server listening on port ${port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

start();
