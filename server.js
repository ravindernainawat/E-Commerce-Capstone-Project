require("dotenv").config();
const dns = require("dns");
if (process.platform === "win32" || process.env.FORCE_PUBLIC_DNS === "true") {
  try { dns.setServers(["8.8.8.8", "1.1.1.1"]); } catch (_) {}
}
const http = require("http");
const mongoose = require("mongoose");
const { Server } = require("socket.io");
const app = require("./app");
const { registerSocketHandlers } = require("./socket");
const { startEventListeners } = require("./events");

/* ── Fail-fast environment validation ────────────────────── */
function validateEnv() {
  const required = ["MONGODB_URI", "JWT_ACCESS_SECRET", "JWT_REFRESH_SECRET"];
  const missing = required.filter(k => !process.env[k]);
  if (missing.length) {
    console.error(`Missing required environment variables: ${missing.join(", ")}`);
    process.exit(1);
  }
  if (process.env.JWT_ACCESS_SECRET.length < 16) {
    console.error("JWT_ACCESS_SECRET must be at least 16 characters long");
    process.exit(1);
  }
  if (process.env.JWT_REFRESH_SECRET.length < 16) {
    console.error("JWT_REFRESH_SECRET must be at least 16 characters long");
    process.exit(1);
  }
  const effectiveOrigin = process.env.CLIENT_ORIGIN || process.env.RENDER_EXTERNAL_URL || process.env.RAILWAY_PUBLIC_DOMAIN;
  if (process.env.NODE_ENV === "production" && (!effectiveOrigin || effectiveOrigin === "*")) {
    console.warn("[WARN] CLIENT_ORIGIN is not restricted in production; allowing all origins for single-service hosting.");
  }
}
validateEnv();

const allowedOrigins = app.get("allowedOrigins") || "*";
const server = http.createServer(app);
const io = new Server(server, {
  cors: {
    origin: true,
    methods: ["GET", "POST", "PATCH", "DELETE"]
  },
  allowRequest: (req, callback) => {
    const origin = req.headers.origin;
    if (!origin || allowedOrigins === "*") return callback(null, true);
    const normalized = origin.replace(/\/+$/, "");
    const host = req.headers.host;
    if (host && (normalized === `http://${host}` || normalized === `https://${host}`)) {
      return callback(null, true);
    }
    if (allowedOrigins.includes(normalized)) return callback(null, true);
    return callback("Not allowed by CORS", false);
  }
});
app.set("io", io);

registerSocketHandlers(io);
startEventListeners(io);

const port = process.env.PORT || 5000;
mongoose.connect(process.env.MONGODB_URI)
  .then(() => server.listen(port, "0.0.0.0", () => console.log(`API and Socket.IO running on http://localhost:${port} [${process.env.NODE_ENV || "development"}]`)))
  .catch(err => { console.error("MongoDB connection error:", err.message); process.exit(1); });

/* ── Graceful Shutdown ───────────────────────────────────── */
function gracefulShutdown(signal) {
  console.log(`\nReceived ${signal}, shutting down gracefully...`);
  server.close(async () => {
    console.log("HTTP and Socket.IO server closed.");
    try {
      await mongoose.connection.close();
      console.log("MongoDB connection closed.");
    } catch (err) {
      console.error("Error closing MongoDB connection:", err);
    }
    process.exit(0);
  });
}
process.on("SIGINT", () => gracefulShutdown("SIGINT"));
process.on("SIGTERM", () => gracefulShutdown("SIGTERM"));

module.exports = { app, server };
