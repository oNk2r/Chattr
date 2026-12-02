import express from "express";
import http from "http";
import { Server } from "socket.io";
import User from "../models/user.model.js";
import Conversation from "../models/conversation.model.js";
import Message from "../models/message.model.js";

const app = express();
const server = http.createServer(app);

const allowedOrigin = process.env.FRONTEND_URL || "http://localhost:5173";

const io = new Server(server, {
  cors: { origin: [allowedOrigin], credentials: true },
  pingTimeout: 20000,
  pingInterval: 25000,
});

// online users map = { userId: Set<socketId> }
const userSocketMap = new Map();

function isUserOnline(userId) {
  const sockets = userSocketMap.get(String(userId));
  return Boolean(sockets && sockets.size > 0);
}

function getOnlineUserIds() {
  return Array.from(userSocketMap.keys());
}

function getReceiverSocketIds(userId) {
  const key = String(userId);
  return Array.from(userSocketMap.get(key) || []);
}

function getReceiverSocketId(userId) {
  return getReceiverSocketIds(userId)[0];
}

function emitToUser(userId, event, payload, excludeSocketId = null) {
  for (const socketId of getReceiverSocketIds(userId)) {
    if (excludeSocketId && socketId === excludeSocketId) continue;
    io.to(socketId).emit(event, payload);
  }
}

function emitToUsers(userIds, event, payload, excludeUserId = null) {
  const seen = new Set();
  for (const userId of userIds) {
    const key = String(userId);
    if (seen.has(key)) continue;
    if (excludeUserId && key === String(excludeUserId)) continue;
    seen.add(key);
    emitToUser(key, event, payload);
  }
}

async function markPendingMessagesDelivered(userKey) {
  try {
    const userConversations = await Conversation.find({ participants: userKey }).select("_id");
    const conversationIds = userConversations.map((c) => c._id);

    const filter = {
      senderId: { $ne: userKey },
      "deliveredTo.userId": { $ne: userKey },
      $or: [{ receiverId: userKey }, { conversationId: { $in: conversationIds } }],
    };

    const undelivered = await Message.find(filter).select("_id senderId conversationId status");
    if (undelivered.length === 0) return;

    const now = new Date();
    const messageIds = undelivered.map((m) => m._id);

    await Message.updateMany(
      { _id: { $in: messageIds } },
      {
        $push: { deliveredTo: { userId: userKey, at: now } },
      },
    );

    await Message.updateMany(
      { _id: { $in: messageIds }, status: "sent" },
      { $set: { status: "delivered" } },
    );

    // Group updates by conversationId -> notify senders
    const byConversation = new Map();
    for (const msg of undelivered) {
      const convId = msg.conversationId ? String(msg.conversationId) : null;
      if (!convId) continue;
      if (!byConversation.has(convId)) {
        byConversation.set(convId, { senderIds: new Set(), messageIds: [] });
      }
      const entry = byConversation.get(convId);
      entry.senderIds.add(String(msg.senderId));
      entry.messageIds.push(String(msg._id));
    }

    for (const [conversationId, info] of byConversation.entries()) {
      emitToUsers(Array.from(info.senderIds), "message:status", {
        conversationId,
        messageIds: info.messageIds,
        status: "delivered",
        userId: userKey,
        at: now,
      });
    }
  } catch (error) {
    console.error("Error marking pending messages delivered:", error.message);
  }
}

export async function markConversationMessagesRead(conversationId, userKey) {
  const conversation = await Conversation.findOne({
    _id: conversationId,
    participants: userKey,
  }).select("participants");

  if (!conversation) return null;

  const unreadMessages = await Message.find({
    conversationId,
    senderId: { $ne: userKey },
    "readBy.userId": { $ne: userKey },
  }).select("_id senderId");

  if (unreadMessages.length === 0) return { messageIds: [], participants: conversation.participants };

  const now = new Date();
  const messageIds = unreadMessages.map((m) => m._id);

  await Message.updateMany(
    { _id: { $in: messageIds } },
    {
      $set: { status: "read" },
      $push: { readBy: { userId: userKey, at: now } },
    },
  );

  // Also ensure deliveredTo contains this user
  await Message.updateMany(
    { _id: { $in: messageIds }, "deliveredTo.userId": { $ne: userKey } },
    { $push: { deliveredTo: { userId: userKey, at: now } } },
  );

  emitToUsers(conversation.participants, "message:status", {
    conversationId: String(conversationId),
    messageIds: messageIds.map(String),
    status: "read",
    userId: String(userKey),
    at: now,
  });

  return { messageIds, participants: conversation.participants };
}

io.on("connection", async (socket) => {
  const userId = socket.handshake.query.userId;
  const userKey = userId ? String(userId) : null;

  if (userKey) {
    const wasOffline = !isUserOnline(userKey);
    if (!userSocketMap.has(userKey)) {
      userSocketMap.set(userKey, new Set());
    }
    userSocketMap.get(userKey).add(socket.id);

    try {
      const user = await User.findById(userKey).select("fullName");
      if (user) {
        socket.data.fullName = user.fullName;
      }
    } catch {
      // Ignore user lookup failure
    }

    if (wasOffline) {
      io.emit("userPresenceChanged", { userId: userKey, isOnline: true });
    }
    io.emit("getOnlineUsers", getOnlineUserIds());
    markPendingMessagesDelivered(userKey);
  } else {
    socket.emit("getOnlineUsers", getOnlineUserIds());
  }

  socket.on("typing:start", async ({ conversationId }) => {
    if (!userKey || !conversationId) return;
    try {
      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: userKey,
      }).select("participants");
      if (!conversation) return;

      emitToUsers(
        conversation.participants,
        "typing:update",
        {
          conversationId: String(conversationId),
          userId: userKey,
          fullName: socket.data.fullName || "Someone",
          isTyping: true,
        },
        userKey,
      );
    } catch {
      // Ignore malformed conversation ID
    }
  });

  socket.on("typing:stop", async ({ conversationId }) => {
    if (!userKey || !conversationId) return;
    try {
      const conversation = await Conversation.findOne({
        _id: conversationId,
        participants: userKey,
      }).select("participants");
      if (!conversation) return;

      emitToUsers(
        conversation.participants,
        "typing:update",
        {
          conversationId: String(conversationId),
          userId: userKey,
          fullName: socket.data.fullName || "Someone",
          isTyping: false,
        },
        userKey,
      );
    } catch {
      // Ignore malformed conversation ID
    }
  });

  socket.on("messages:read", async ({ conversationId }) => {
    if (!userKey || !conversationId) return;
    try {
      await markConversationMessagesRead(conversationId, userKey);
    } catch {
      // Ignore invalid read receipts
    }
  });

  socket.on("disconnect", async () => {
    if (userKey && userSocketMap.has(userKey)) {
      const sockets = userSocketMap.get(userKey);
      sockets.delete(socket.id);
      if (sockets.size === 0) {
        userSocketMap.delete(userKey);
        const lastSeen = new Date();
        try {
          await User.findByIdAndUpdate(userKey, { lastSeen });
        } catch {
          // Ignore DB update error on disconnect
        }
        io.emit("userPresenceChanged", {
          userId: userKey,
          isOnline: false,
          lastSeen,
        });
      }
    }
    io.emit("getOnlineUsers", getOnlineUserIds());
  });
});

export {
  app,
  server,
  io,
  isUserOnline,
  getOnlineUserIds,
  getReceiverSocketId,
  getReceiverSocketIds,
  emitToUser,
  emitToUsers,
};
