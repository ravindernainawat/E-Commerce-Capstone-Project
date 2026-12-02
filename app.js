const path = require("path");
const express = require("express");
const cors = require("cors");
const helmet = require("helmet");
const rateLimit = require("express-rate-limit");
const mongoose = require("mongoose");
const morgan = require("morgan");
const swaggerUi = require("swagger-ui-express");
const swaggerDocument = require("./docs/swagger.json");
const routes = require("./routes");
const { errorHandler, notFound } = require("./middleware/errors");

const app = express();

/* ── Reverse Proxy & Allowed Origins ─────────────────────── */
app.set("trust proxy", 1);

function getAllowedOrigins() {
  const raw = process.env.CLIENT_ORIGIN
    || process.env.RENDER_EXTERNAL_URL
    || (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : "")
    || "*";
  if (raw.trim() === "*") return "*";
  return raw.split(",").map(s => s.trim().replace(/\/+$/, "")).filter(Boolean);
}

const allowedOrigins = getAllowedOrigins();
app.set("allowedOrigins", allowedOrigins);

/* ── HTTP Logging (skip in test environment) ──────────────── */
if (process.env.NODE_ENV !== "test") {
  app.use(morgan(process.env.NODE_ENV === "production" ? "combined" : "dev"));
}

/* ── Security ────────────────────────────────────────────── */
app.use(helmet({ contentSecurityPolicy: false }));
app.use(cors((req, callback) => {
  const origin = req.header("Origin");
  const normalizedOrigin = origin ? origin.replace(/\/+$/, "") : "";
  const host = req.get("host");
  const selfOrigin = host ? `${req.protocol}://${host}` : "";

  if (
    !origin ||
    allowedOrigins === "*" ||
    (selfOrigin && normalizedOrigin === selfOrigin) ||
    allowedOrigins.includes(normalizedOrigin)
  ) {
    return callback(null, { origin: true });
  }
  return callback(new Error("Not allowed by CORS"));
}));
app.use(express.json({ limit: "1mb" }));

/* ── Static Files (Interactive Frontend Demo) ─────────────── */
app.get("/favicon.ico", (req, res) => res.status(204).end());
app.use(express.static(path.join(__dirname, "public")));

/* ── Rate limiting on auth routes ────────────────────────── */
app.use("/api/auth", rateLimit({
  windowMs: 15 * 60 * 1000,   // 15-minute window
  max: 30,                     // 30 requests per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: "Too many requests, please try again later" }
}));

/* ── System Health Endpoint ──────────────────────────────── */
app.get("/health", (req, res) => {
  const dbState = mongoose.connection.readyState;
  const states = { 0: "disconnected", 1: "connected", 2: "connecting", 3: "disconnecting" };
  const isHealthy = dbState === 1;

  res.status(isHealthy ? 200 : 503).json({
    status: isHealthy ? "ok" : "degraded",
    timestamp: new Date().toISOString(),
    uptime: process.uptime(),
    database: {
      status: states[dbState] || "unknown",
      readyState: dbState
    },
    environment: process.env.NODE_ENV || "development"
  });
});

/* ── Swagger API Documentation ───────────────────────────── */
app.use("/api/docs", swaggerUi.serve, (req, res, next) => {
  const currentServerUrl = `${req.protocol}://${req.get("host")}`;
  const dynamicSpec = {
    ...swaggerDocument,
    servers: [
      { url: currentServerUrl, description: "Active Server" },
      ...(swaggerDocument.servers || []).filter(s => s.url !== currentServerUrl)
    ]
  };
  return swaggerUi.setup(dynamicSpec)(req, res, next);
});

/* ── Routes ──────────────────────────────────────────────── */
app.get("/api", (req, res) => res.json({ 
  success: true, 
  modules: ["auth", "users", "products", "cart", "orders", "reports", "notifications"],
  documentation: "/api/docs"
}));

app.use("/api", routes);

/* ── Centralized Error Handling ──────────────────────────── */
app.use(notFound);
app.use(errorHandler);

module.exports = app;
