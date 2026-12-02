import mongoose from "mongoose";
import User from "../models/user.model.js";
import Message from "../models/message.model.js";
import Conversation from "../models/conversation.model.js";
import { hasImageKitConfig, uploadChatMedia } from "../lib/imagekit.js";
import {
  emitToUsers,
  isUserOnline,
  markConversationMessagesRead,
} from "../lib/socket.js";
import {
  ensureDirectConversation,
  getConversations,
} from "./conversation.controller.js";

const DEFAULT_PAGE_LIMIT = 30;
const MAX_PAGE_LIMIT = 60;

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function resolveConversationForUser(targetId, myId) {
  if (!mongoose.Types.ObjectId.isValid(targetId)) {
    return { errorStatus: 400, errorMessage: "Invalid conversation or user ID" };
  }

  // First try treating targetId as a Conversation ID
  const existingConv = await Conversation.findOne({
    _id: targetId,
    participants: myId,
  });
  if (existingConv) {
    return { conversation: existingConv };
  }

  // Otherwise check if targetId is a User ID for a direct message
  const targetUser = await User.findById(targetId).select("_id");
  if (!targetUser) {
    return { errorStatus: 404, errorMessage: "Conversation not found" };
  }

  if (String(targetUser._id) === String(myId)) {
    return { errorStatus: 400, errorMessage: "Cannot message yourself" };
  }

  const dmConversation = await ensureDirectConversation(myId, targetUser._id);
  return { conversation: dmConversation };
}

export async function getUsersForSidebar(req, res) {
  try {
    const loggedInUserId = req.user._id;

    const filteredUsers = await User.find({ _id: { $ne: loggedInUserId } })
      .select("-clerkId")
      .sort({ fullName: 1 });

    res.status(200).json(filteredUsers);
  } catch (error) {
    console.error("Error in getUsersForSidebar:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function getConversationsForSidebar(req, res) {
  return getConversations(req, res);
}

export async function getMessages(req, res) {
  try {
    const { id: targetId } = req.params;
    const myId = req.user._id;

    const { conversation, errorStatus, errorMessage } = await resolveConversationForUser(
      targetId,
      myId,
    );
    if (!conversation) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    const parsedLimit = Number.parseInt(req.query.limit, 10);
    const limit =
      Number.isFinite(parsedLimit) && parsedLimit > 0
        ? Math.min(parsedLimit, MAX_PAGE_LIMIT)
        : DEFAULT_PAGE_LIMIT;

    const cursor = typeof req.query.cursor === "string" ? req.query.cursor.trim() : "";
    const around = typeof req.query.around === "string" ? req.query.around.trim() : "";

    const baseQuery = { conversationId: conversation._id };

    let messages = [];
    let hasMore = false;

    if (around && mongoose.Types.ObjectId.isValid(around)) {
      const targetMsg = await Message.findOne({
        _id: around,
        conversationId: conversation._id,
      });

      if (targetMsg) {
        const olderThanTarget = await Message.find({
          ...baseQuery,
          $or: [
            { createdAt: { $lt: targetMsg.createdAt } },
            { createdAt: targetMsg.createdAt, _id: { $lt: targetMsg._id } },
          ],
        })
          .populate("senderId", "fullName profilePic")
          .sort({ createdAt: -1, _id: -1 })
          .limit(16);

        const newerAndTarget = await Message.find({
          ...baseQuery,
          $or: [
            { createdAt: { $gt: targetMsg.createdAt } },
            { createdAt: targetMsg.createdAt, _id: { $gte: targetMsg._id } },
          ],
        })
          .populate("senderId", "fullName profilePic")
          .sort({ createdAt: 1, _id: 1 });

        hasMore = olderThanTarget.length === 16;
        const trimmedOlder = hasMore ? olderThanTarget.slice(0, 15) : olderThanTarget;
        messages = [...trimmedOlder.reverse(), ...newerAndTarget];
      }
    }

    if (messages.length === 0) {
      const query = { ...baseQuery };

      if (cursor && mongoose.Types.ObjectId.isValid(cursor)) {
        const cursorMsg = await Message.findOne({
          _id: cursor,
          conversationId: conversation._id,
        }).select("createdAt _id");

        if (cursorMsg) {
          query.$or = [
            { createdAt: { $lt: cursorMsg.createdAt } },
            { createdAt: cursorMsg.createdAt, _id: { $lt: cursorMsg._id } },
          ];
        }
      }

      const docs = await Message.find(query)
        .populate("senderId", "fullName profilePic")
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit + 1);

      hasMore = docs.length > limit;
      const sliced = hasMore ? docs.slice(0, limit) : docs;
      messages = sliced.reverse();
    }

    const nextCursor = hasMore && messages.length > 0 ? String(messages[0]._id) : null;

    res.status(200).json({
      conversationId: String(conversation._id),
      messages,
      hasMore,
      nextCursor,
    });
  } catch (error) {
    console.error("Error in getMessages:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function sendMessage(req, res) {
  try {
    const rawText = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const { id: targetId } = req.params;
    const senderId = req.user._id;

    const { conversation, errorStatus, errorMessage } = await resolveConversationForUser(
      targetId,
      senderId,
    );
    if (!conversation) {
      return res.status(errorStatus).json({ message: errorMessage });
    }

    if (!rawText && !req.file) {
      return res.status(400).json({ message: "Message text or attachment is required" });
    }

    let imageUrl;
    let videoUrl;
    let fileAttachment;

    if (req.file) {
      if (!hasImageKitConfig()) {
        return res.status(500).json({ message: "Media upload is not configured" });
      }

      const uploaded = await uploadChatMedia(req.file);
      if (req.file.mimetype.startsWith("image/")) {
        imageUrl = uploaded.url;
      } else if (req.file.mimetype.startsWith("video/")) {
        videoUrl = uploaded.url;
      } else {
        fileAttachment = uploaded;
      }
    }

    const otherParticipants = conversation.participants.filter(
      (p) => String(p) !== String(senderId),
    );
    const now = new Date();
    const onlineRecipients = otherParticipants.filter((p) => isUserOnline(p));
    const deliveredTo = onlineRecipients.map((p) => ({ userId: p, at: now }));
    const initialStatus = onlineRecipients.length > 0 ? "delivered" : "sent";

    const receiverId = !conversation.isGroup ? otherParticipants[0] : undefined;

    const newMessage = new Message({
      conversationId: conversation._id,
      senderId,
      ...(receiverId ? { receiverId } : {}),
      ...(rawText ? { text: rawText } : {}),
      image: imageUrl,
      video: videoUrl,
      file: fileAttachment,
      status: initialStatus,
      deliveredTo,
    });

    await newMessage.save();

    conversation.lastMessage = newMessage._id;
    conversation.lastMessageAt = newMessage.createdAt;
    await conversation.save();

    const populatedMessage = await Message.findById(newMessage._id)
      .populate("senderId", "fullName profilePic")
      .lean();

    emitToUsers(conversation.participants, "newMessage", {
      ...populatedMessage,
      conversationId: String(conversation._id),
    });

    res.status(201).json({
      ...populatedMessage,
      conversationId: String(conversation._id),
    });
  } catch (error) {
    console.error("Error in sendMessage:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function markMessagesRead(req, res) {
  try {
    const { conversationId } = req.params;
    const myId = req.user._id;

    if (!mongoose.Types.ObjectId.isValid(conversationId)) {
      return res.status(400).json({ message: "Invalid conversation ID" });
    }

    const result = await markConversationMessagesRead(conversationId, myId);
    if (!result) {
      return res.status(404).json({ message: "Conversation not found" });
    }

    res.status(200).json({
      conversationId,
      readCount: result.messageIds.length,
    });
  } catch (error) {
    console.error("Error in markMessagesRead:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}

export async function searchMessages(req, res) {
  try {
    const myId = req.user._id;
    const rawQuery = typeof req.query.q === "string" ? req.query.q.trim() : "";
    const conversationId =
      typeof req.query.conversationId === "string" ? req.query.conversationId.trim() : "";

    if (!rawQuery) {
      return res.status(200).json([]);
    }

    let allowedConversationIds = [];
    if (conversationId) {
      if (!mongoose.Types.ObjectId.isValid(conversationId)) {
        return res.status(400).json({ message: "Invalid conversation ID" });
      }
      const conv = await Conversation.findOne({
        _id: conversationId,
        participants: myId,
      }).select("_id");
      if (!conv) {
        return res.status(404).json({ message: "Conversation not found" });
      }
      allowedConversationIds = [conv._id];
    } else {
      const userConversations = await Conversation.find({ participants: myId }).select("_id");
      allowedConversationIds = userConversations.map((c) => c._id);
    }

    if (allowedConversationIds.length === 0) {
      return res.status(200).json([]);
    }

    const pattern = new RegExp(escapeRegex(rawQuery), "i");

    const results = await Message.find({
      conversationId: { $in: allowedConversationIds },
      $or: [{ text: pattern }, { "file.name": pattern }],
    })
      .populate("senderId", "fullName profilePic")
      .populate({
        path: "conversationId",
        select: "isGroup name participants",
        populate: { path: "participants", select: "fullName profilePic" },
      })
      .sort({ createdAt: -1 })
      .limit(30)
      .lean();

    res.status(200).json(results);
  } catch (error) {
    console.error("Error in searchMessages:", error.message);
    res.status(500).json({ message: "Internal server error" });
  }
}
