import Fastify from "fastify";
import cors from "@fastify/cors";
import jwt from "@fastify/jwt";
import multipart from "@fastify/multipart";
import dotenv from "dotenv";
import { connectDB } from "./config/db";

// Route imports
import authRoutes from "./routes/auth";
import galleryRoutes from "./routes/galleries";
import photoRoutes from "./routes/photos";
import wishlistRoutes from "./routes/wishlist";

// Load environment variables
dotenv.config();

const server = Fastify({
  logger: true,
});

// Define fastify type extension for authentication
declare module "fastify" {
  export interface FastifyInstance {
    authenticate: any;
  }
}

// Register Plugins
const registerPlugins = async () => {
  // CORS configuration
  await server.register(cors, {
    origin: "*", // Configure this appropriately for production
    methods: ["GET", "POST", "PUT", "DELETE"],
  });

  // JWT configuration
  await server.register(jwt, {
    secret: process.env.JWT_SECRET || "super_secret_fallback_key",
  });

  // Multipart configuration for file uploads
  await server.register(multipart, {
    limits: {
      fileSize: 50 * 1024 * 1024, // 50MB max file size
    },
  });

  // JWT Authentication decorator
  server.decorate("authenticate", async function (request: any, reply: any) {
    try {
      await request.jwtVerify();
    } catch (err) {
      reply.send(err);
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

    // 3. Register Routes (To be implemented in Phase 2)
    server.get("/health", async () => {
      return { status: "ok", timestamp: new Date().toISOString() };
    });

    server.get("/", () => {
      return { message: "Welcome to Easy Album API" };
    });

    await server.register(authRoutes, { prefix: "/api/v1/auth" });
    await server.register(galleryRoutes, { prefix: "/api/v1/galleries" });
    await server.register(photoRoutes, { prefix: "/api/v1/photos" });
    await server.register(wishlistRoutes, { prefix: "/api/v1/wishlist" });

    // 4. Start Server
    const port = parseInt(process.env.PORT || "3000", 10);
    await server.listen({ port, host: "0.0.0.0" });

    server.log.info(`Server listening on port ${port}`);
  } catch (err) {
    server.log.error(err);
    process.exit(1);
  }
};

start();
