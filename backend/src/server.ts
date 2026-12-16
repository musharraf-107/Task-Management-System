import "dotenv/config";
import { createServer } from "node:http";
import express, { type ErrorRequestHandler } from "express";
import cors from "cors";
import compression from "compression";

import pool from "./config/database.js";
import authRoutes from "./routes/auth.routes.js";
import taskRoutes from "./routes/task.routes.js";
import userRoutes from "./routes/user.routes.js";
import chatRoutes, { findUser } from "./routes/chat.routes.js";
import fileRoutes from "./routes/file.routes.js";
import { initSocket } from "./routes/socket.js";

const REQUIRED_ENV = ["JWT_SECRET"] as const;
for (const key of REQUIRED_ENV) {
  if (!process.env[key]) {
    console.error(`Missing required environment variable: ${key}`);
    process.exit(1);
  }
}

const app = express();
const PORT = process.env.PORT || 5000;
const allowedOrigins = (process.env.CLIENT_URL ?? "http://localhost:5173")
  .split(",")
  .map((o) => o.trim());

app.disable("x-powered-by");
app.use(compression());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: "100kb" }));

app.use("/api/auth", authRoutes);
app.use("/api/tasks", taskRoutes);
app.use("/api/users", userRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/files", fileRoutes);

app.get("/", (_req, res) => {
  res.send("Backend server is running!");
});

const errorHandler: ErrorRequestHandler = (err, _req, res, _next) => {
  console.error("Unhandled error:", err);
  if (res.headersSent) return;
  const status = typeof err?.status === "number" ? err.status : 500;
  res.status(status).json({
    message: status >= 500 ? "Internal server error" : err.message || "Request failed",
  });
};
app.use(errorHandler);

const httpServer = createServer(app);
initSocket(httpServer, findUser);

async function startServer() {
  try {
    const connection = await pool.getConnection();
    console.log("MySQL connected successfully!");
    connection.release();

    httpServer.listen(PORT, () => {
      console.log(`Server running on port ${PORT}`);
    });
  } catch (error) {
    console.error("Database connection failed:", error);
    process.exit(1);
  }
}

function shutdown() {
  httpServer.close(async () => {
    await pool.end().catch(() => {});
    process.exit(0);
  });
}
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);

startServer();