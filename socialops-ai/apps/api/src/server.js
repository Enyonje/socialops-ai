import { buildApp } from "./app.js";
import { config } from "./config.js";
import { prisma } from "./db.js";
import { processDuePublications } from "./publishing/worker.js";
import { processDueAutopilots } from "./autopilot/engine.js";

const app = await buildApp();

const allowedOrigins = (
  process.env.CORS_ORIGINS ||
  "https://socialops.nexusthecore.com, https://nexusthecore.com,http://localhost:5173"
)
  .split(",")
  .map((o) => o.trim())
  .filter(Boolean);

app.addHook("onRequest", async (req, rep) => {
  const origin = req.headers.origin;
  if (origin && allowedOrigins.includes(origin)) {
    rep.header("Access-Control-Allow-Origin", origin);
    rep.header("Vary", "Origin");
    rep.header("Access-Control-Allow-Credentials", "true");
    rep.header("Access-Control-Allow-Methods", "GET, POST, PUT, PATCH, DELETE, OPTIONS");
    rep.header("Access-Control-Allow-Headers", "Content-Type, Authorization");
  }

  if (req.method === "OPTIONS") {
    return rep.code(204).send();
  }
});

const worker = setInterval(async () => {
  try {
    await processDuePublications({ logger: app.log });
  } catch (error) {
    app.log.error(error, "Publishing queue worker failed");
  }
}, config.poll);
worker.unref();

const autopilotWorker = setInterval(async () => {
  try {
    await processDueAutopilots({ logger: app.log });
  } catch (error) {
    app.log.error(error, "Autopilot worker failed");
  }
}, Number(process.env.AUTOPILOT_TICK_MS || 15 * 60 * 1000));
autopilotWorker.unref();

let shuttingDown = false;
async function shutdown(signal) {
  if (shuttingDown) return;
  shuttingDown = true;
  app.log.info(`Received ${signal}; shutting down SocialOps API`);
  clearInterval(worker);
  clearInterval(autopilotWorker);
  await app.close();
  await prisma.$disconnect();
  process.exit(0);
}
process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));

try {
  await app.listen({ port: config.port, host: "0.0.0.0" });
} catch (error) {
  app.log.error(error);
  await prisma.$disconnect();
  process.exit(1);
}