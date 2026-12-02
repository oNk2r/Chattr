import express from "express";
import dotenv from "dotenv";
dotenv.config();
import connectDB from "./lib/db.js";
import cors from "cors";
import dns from "dns";
import { clerkMiddleware } from "@clerk/express";
import fs from "fs";
import path from "path";
import multer from "multer";
import clerkWebhook from "./webhooks/clerk.webhook.js";
import job from "./lib/cron.js";
import authRoutes from "./routes/auth.route.js";
import conversationRoutes from "./routes/conversation.route.js";
import messageRoutes from "./routes/message.route.js";
import { server, app } from "./lib/socket.js";

dns.setServers(["1.1.1.1", "8.8.8.8"]);

const PORT = process.env.PORT || 3000;
const FRONTEND_URL = process.env.FRONTEND_URL || "http://localhost:5173";

const publicDir = path.join(process.cwd(), "public");

app.use("/api/webhooks/clerk", express.raw({ type: "application/json" }), clerkWebhook);

app.use(express.json());
app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(clerkMiddleware());

app.get("/health", (req, res) => {
  res.status(200).json({ status: "ok" });
});

app.use("/api/auth", authRoutes);
app.use("/api/conversations", conversationRoutes);
app.use("/api/messages", messageRoutes);

app.use("/api", (req, res) => {
  res.status(404).json({ message: "API route not found" });
});

if (fs.existsSync(publicDir)) {
  app.use(express.static(publicDir));
  app.get("/{*any}", (req, res, next) => {
    res.sendFile(path.join(publicDir, "index.html"), (err) => next(err));
  });
}

app.use((err, req, res, _next) => {
  if (err instanceof multer.MulterError) {
    if (err.code === "LIMIT_FILE_SIZE") {
      return res.status(413).json({ message: "File is too large. Maximum size is 25MB." });
    }
    return res.status(400).json({ message: err.message });
  }

  if (
    err?.message === "Unsupported file type" ||
    err?.message === "Executable and script files are not allowed" ||
    err?.message === "Only image and video uploads are allowed"
  ) {
    return res.status(400).json({ message: err.message });
  }

  console.error("Unhandled server error:", err);
  return res.status(500).json({ message: "Internal server error" });
});

server.listen(PORT, () => {
  connectDB();
  console.log(`Server is running on port ${PORT}`);

  if (process.env.NODE_ENV === "production") {
    job.start();
  }
});