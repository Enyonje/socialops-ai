import Fastify from "fastify";
import cors from "@fastify/cors";
import helmet from "@fastify/helmet";
import rateLimit from "@fastify/rate-limit";
import rawBody from "fastify-raw-body";
import { config } from "./config.js";
import { routes } from "./routes.js";
import { prisma } from "./db.js";
import { registerGovernedRoutes } from "./governed/routes.js";
import { registerAuth } from "./auth.js";

const normalizedOrigins = (config.origins || [])
  .map((origin) => String(origin || "").trim().replace(/\/+$/, ""))
  .filter(Boolean);

function isOriginAllowed(origin) {
  if (!origin) return true;
  if (normalizedOrigins.includes("*")) return true;
  const cleaned = String(origin).trim().replace(/\/+$/, "");
  return normalizedOrigins.includes(cleaned);
}

export async function buildApp() {
  const app = Fastify({ logger: true, trustProxy: true, bodyLimit: 2 * 1024 * 1024 });
  await app.register(helmet, { crossOriginResourcePolicy: { policy: "cross-origin" } });
  await app.register(cors, {
    origin(origin, callback) {
      if (isOriginAllowed(origin)) return callback(null, true);
      return callback(null, false);
    },
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "X-Requested-With"],
    exposedHeaders: ["Content-Length"],
  });
  await app.register(rateLimit, { max: 120, timeWindow: "1 minute" });
  await app.register(rawBody, { field: "rawBody", global: false, encoding: false, runFirst: true });
  app.setErrorHandler((error, request, reply) => {
    request.log.error(error);
    if (error.name === "ZodError") error.statusCode = 400;
    const status = error.statusCode && error.statusCode >= 400 && error.statusCode < 500 ? error.statusCode : 500;
    reply.code(status).send({ error: status === 500 ? "Internal server error" : error.message });
  });
  registerAuth(app, prisma);
  await routes(app);
  registerGovernedRoutes(app, prisma);
  return app;
}